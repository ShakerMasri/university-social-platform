// The local server's stop runs once, however many stop requests arrive. One
// Ctrl+C can bring two on Linux/macOS: the terminal's SIGINT and local.mts's
// SIGTERM (tools/database/interactive-server.ts), and the control channel's
// "stop" can come at any time. A request while the stop runs, or after it
// failed, does nothing, so a failure is reported once.

/** Returns the request function; `stop` runs on the first call only. */
export function stopOnce(stop: () => Promise<void>, reportFailure: (error: unknown) => void): () => void {
  let requested = false;
  return () => {
    if (requested) return;
    requested = true;
    void stop().catch(reportFailure);
  };
}
