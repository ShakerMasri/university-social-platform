// Ctrl+C while npm run dev or npm run preview:local serves the app (local.mts →
// preview()). The server (tools/identity/server.mts) stops itself on Ctrl+C: it
// closes, removes its control file .cache/m2-preview.json and prints "Local
// synthetic server stopped". local.mts has to stay alive meanwhile: on Windows a
// Node process's direct children end with it (a job object), so exiting at once
// cut the server's stop short and left the file behind.
//
// While the server runs, the first SIGINT is logged and the server is left to
// finish its stop; a second one exits at once with 130, and the next start checks
// and removes a stale control file. Linux/macOS also send the server SIGTERM on
// the first one, for a SIGINT that reached only local.mts (kill -INT); the server
// stops once either way (tools/identity/stop-once.ts). Never on Windows, where
// kill() ends a process at once. The migration review before the server keeps
// its own handlers (interrupts.ts); these are added only after it.
//
// A Ctrl+C before the server is ready (before it writes its control file and
// adds its own handlers) ends the server at once. That is an interrupt, like a
// Ctrl+C during the migration review, not a failure: the result says so, and
// local.mts → preview() exits with 130.
import { spawn, type SpawnOptions } from "node:child_process";

export const firstStopLine = "Stopping the local server; press Ctrl+C again to exit at once.";
export const secondStopLine = "Second Ctrl+C: exiting now. The next start checks and removes a stale control file.";
export const interruptedBeforeReadyLine = "Ctrl+C before the local server was ready: it did not start; development data retained.";

/** Windows' exit code for a process ended by Ctrl+C (STATUS_CONTROL_C_EXIT). */
export const windowsCtrlCExitCode = 0xC000013A;

type SignalTarget = {
  on(event: "SIGINT", listener: () => void): unknown;
  off(event: "SIGINT", listener: () => void): unknown;
};

/** The part of a ChildProcess used here. */
export type ServerProcess = {
  readonly pid?: number;
  kill(signal: NodeJS.Signals): boolean;
  once(event: "error", listener: (error: Error) => void): unknown;
  once(event: "exit", listener: (status: number | null, signal: NodeJS.Signals | null) => void): unknown;
};

export type ServerResult = {
  pid: number | undefined; status: number | null; signal: NodeJS.Signals | null; error?: Error;
  /** Ended by Ctrl+C before it was ready: an interrupt (130), not a failure. */
  interruptedBeforeReady: boolean;
};

/** Test seams; each defaults to the real process. */
export type ServerOptions = {
  start?: (args: readonly string[], options: SpawnOptions) => ServerProcess;
  target?: SignalTarget;
  platform?: NodeJS.Platform;
  log?: (message: string) => void;
  exit?: (code: number) => void;
};

/**
 * Runs `node <args>` in this console (same process group, inherited output) and
 * resolves when it exits, with its exit code. Not detached: the server must get
 * the same Ctrl+C as this process. `ready` says whether the server's control
 * file exists: written when it is ready, removed only by its normal stop.
 */
export function runInteractiveServer(args: readonly string[], env: NodeJS.ProcessEnv, ready: () => boolean, options: ServerOptions = {}): Promise<ServerResult> {
  const start = options.start ?? ((serverArgs, spawnOptions) => spawn(process.execPath, serverArgs, spawnOptions));
  const target = options.target ?? process;
  const platform = options.platform ?? process.platform;
  const log = options.log ?? (message => console.error(message));
  const exit = options.exit ?? (code => process.exit(code));

  const server = start(args, { stdio: "inherit", windowsHide: true, env });
  let stopRequested = false;
  const onInterrupt = () => {
    if (stopRequested) {
      log(secondStopLine);
      exit(130);
      return;
    }
    stopRequested = true;
    log(firstStopLine);
    if (platform !== "win32") {
      try { server.kill("SIGTERM"); } catch { /* already gone: its exit is on the way */ }
    }
  };
  target.on("SIGINT", onInterrupt);
  return new Promise(accept => {
    let settled = false;
    const finish = (result: ServerResult) => {
      if (settled) return;
      settled = true;
      target.off("SIGINT", onInterrupt);
      accept(result);
    };
    server.once("error", error => finish({ pid: server.pid, status: null, signal: null, error, interruptedBeforeReady: false }));
    server.once("exit", (status, signal) => {
      // Decided from the server's own end, so it holds even when its exit is
      // handled before this process's own Ctrl+C event: it failed, never wrote its
      // control file, and the Ctrl+C was seen here or is what ended it.
      const endedByCtrlC = stopRequested || (platform === "win32" ? status === windowsCtrlCExitCode : signal === "SIGINT");
      finish({ pid: server.pid, status, signal, interruptedBeforeReady: status !== 0 && endedByCtrlC && !ready() });
    });
  });
}
