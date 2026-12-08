// Ctrl+C (or a closing console) during a run that creates test databases. The
// handlers are installed only while such a run holds the run lock: other
// commands, manual QA above all, keep Node's default or their own handling, so a
// second Ctrl+C can never cut their cleanup short.
//
// While installed, the first signal stops the run's child processes and lets the
// run's finally blocks remove its test databases; a second one exits at once.
// The closing message says the databases were removed only when that is known.

export const interruptSignals = ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"] as const;
export type InterruptSignal = typeof interruptSignals[number];

type SignalTarget = {
  on(event: InterruptSignal, listener: () => void): unknown;
  off(event: InterruptSignal, listener: () => void): unknown;
};

export type RunOutcome = { message: string; exitCode: number; isError: boolean };

// A signal received while the process was blocked (spawnSync) reaches its
// listener only when the event loop runs; one turn of the loop delivers it.
const signalsDelivered = () => new Promise<void>(accept => setImmediate(accept));

export class RunInterrupts {
  signal: InterruptSignal | null = null;
  private cleanupsStarted = 0;
  // A cleanup that throws is never counted as finished.
  private cleanupsFinished = 0;
  private readonly listeners = new Map<InterruptSignal, () => void>();

  private readonly options: {
    stopChildren: () => void;
    exit: (code: number) => void;
    log: (message: string) => void;
    target?: SignalTarget;
  };

  // A plain field, not a parameter property: Node runs this file with type stripping only.
  constructor(options: RunInterrupts["options"]) { this.options = options; }

  get installed() { return this.listeners.size > 0; }

  install() {
    if (this.installed) return;
    const target = this.options.target ?? process;
    for (const signal of interruptSignals) {
      const listener = () => this.handle(signal);
      this.listeners.set(signal, listener);
      target.on(signal, listener);
    }
  }

  uninstall() {
    const target = this.options.target ?? process;
    for (const [signal, listener] of this.listeners) target.off(signal, listener);
    this.listeners.clear();
  }

  private handle(signal: InterruptSignal) {
    if (this.signal) {
      this.options.stopChildren();
      this.options.log("Second interrupt: exiting now. Check for leftovers with npm run db:clean-tests");
      this.options.exit(130);
      return;
    }
    this.signal = signal;
    this.options.log(`Interrupted (${signal}): stopping, then removing this run's test databases. Press Ctrl+C again to exit at once.`);
    // Builds, test runners, servers and browsers may not stop on their own.
    this.options.stopChildren();
  }

  /** Between steps: ends the run early once a signal arrived. */
  async stopIfInterrupted() {
    await signalsDelivered();
    if (this.signal) throw new Error(`Run interrupted (${this.signal})`);
  }

  /**
   * Runs the outermost locked step. A signal that arrived after the step's last
   * checkpoint (during its final cleanup, say) still ends it as interrupted, so a
   * Ctrl+C always gets the closing line and exit code 130. The same holds when the
   * step fails: a Ctrl+C that also ended its blocking child (a psql or docker call)
   * is handled before the caller removes the handlers, which would drop it.
   */
  async runToEnd<T>(run: () => Promise<T>): Promise<T> {
    let result: T;
    try { result = await run(); }
    catch (error) {
      await signalsDelivered();
      throw error;
    }
    await this.stopIfInterrupted();
    return result;
  }

  /** Wraps each removal of a run's test databases, so the outcome is known. */
  async trackCleanup(cleanup: () => Promise<void>) {
    this.cleanupsStarted++;
    await cleanup();
    this.cleanupsFinished++;
  }

  /**
   * The closing message for a run that ended with an error. "Removed" only when
   * the run was interrupted, at least one cleanup ran, every cleanup finished
   * (one that failed never counts as finished),
   * and none of this run's test records is left in the manifest (null: unknown).
   * Otherwise the real error, with a pointer to the leftover check. Only an
   * interrupt that ended in "removed" is not reported as an error.
   */
  outcome(error: unknown, leftoverRecords: readonly string[] | null): RunOutcome {
    const safe = error instanceof Error && !/postgres(?:ql)?:\/\/|password=/i.test(error.message) ? error.message : "Local database operation failed";
    if (!this.signal) return { message: safe, exitCode: 1, isError: true };
    const cleaned = this.cleanupsStarted > 0 && this.cleanupsFinished === this.cleanupsStarted &&
      leftoverRecords !== null && leftoverRecords.length === 0;
    if (cleaned) return { message: `Run stopped by interrupt (${this.signal}); the test databases it created were removed.`, exitCode: 130, isError: false };
    const hint = /db:clean-tests/.test(safe) ? "" : " Check for leftovers with npm run db:clean-tests";
    const when = this.cleanupsStarted === 0 ? " before any test database cleanup ran" : "";
    return { message: `Run stopped by interrupt (${this.signal})${when}: ${safe.replace(/\.$/, "")}.${hint}`, exitCode: 130, isError: true };
  }
}
