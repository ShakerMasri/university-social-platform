import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runChild, sigkillAfterMs, stopAllChildren } from "./child-runs";
import { processExists } from "./run-lock";

// A child that starts a grandchild and both run until stopped: the same shape as
// the Playwright runner starting `next build`, the web server and browsers. On
// Windows the grandchild is detached, so stopping only the direct child would
// leave it running (checked: the test fails with a plain child.kill()); only the
// whole-tree stop passes. Elsewhere the run's process group is the tree.
const grandchild = "setInterval(() => {}, 1000);";
const child = (pidFile: string) => `
  const { spawn } = require("node:child_process");
  const { writeFileSync } = require("node:fs");
  const descendant = spawn(process.execPath, ["-e", ${JSON.stringify(grandchild)}], { stdio: "ignore", windowsHide: true, detached: ${process.platform === "win32"} });
  writeFileSync(${JSON.stringify(pidFile)}, JSON.stringify({ child: process.pid, grandchild: descendant.pid }));
  setInterval(() => {}, 1000);
`;

async function waitFor(condition: () => boolean, ms: number) {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) return false;
    await new Promise(accept => setTimeout(accept, 50));
  }
  return true;
}

let directory: string | undefined, started: number[] = [];
afterEach(() => {
  // Never leave a test process behind, even when an assertion failed.
  for (const pid of started) if (processExists(pid)) process.kill(pid);
  started = [];
  if (directory) rmSync(directory, { recursive: true, force: true });
  directory = undefined;
});

describe("interrupting a run's child processes", () => {
  it("stops the child and the processes it started within a few seconds", async () => {
    directory = mkdtempSync(join(tmpdir(), "usp-child-runs-"));
    const pidFile = join(directory, "pids.json");
    const run = runChild(["-e", child(pidFile)], { env: process.env });
    expect(await waitFor(() => existsSync(pidFile) && readFileSync(pidFile, "utf8").length > 0, 10_000)).toBe(true);
    const pids = JSON.parse(readFileSync(pidFile, "utf8")) as { child: number; grandchild: number };
    started = [pids.child, pids.grandchild];
    expect(processExists(pids.child) && processExists(pids.grandchild)).toBe(true);

    const interruptedAt = Date.now();
    stopAllChildren(); // what the interrupt handler does
    const result = await run;
    expect(result.status).not.toBe(0);
    expect(await waitFor(() => !processExists(pids.child) && !processExists(pids.grandchild), 5_000)).toBe(true);
    expect(Date.now() - interruptedAt).toBeLessThan(5_000);
  }, 20_000);

  // Windows stops the tree with taskkill /F at once; there is no SIGTERM step.
  it.skipIf(process.platform === "win32")("Linux/macOS: kills a process group that ignores SIGTERM after the grace period", async () => {
    directory = mkdtempSync(join(tmpdir(), "usp-child-runs-"));
    const pidFile = join(directory, "pid");
    const stubborn = `process.on("SIGTERM", () => {}); require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`;
    const run = runChild(["-e", stubborn], { env: process.env });
    expect(await waitFor(() => existsSync(pidFile) && readFileSync(pidFile, "utf8").length > 0, 10_000)).toBe(true);
    const pid = Number(readFileSync(pidFile, "utf8"));
    started = [pid];
    const interruptedAt = Date.now();
    stopAllChildren();
    await new Promise(accept => setTimeout(accept, 500));
    expect(processExists(pid)).toBe(true); // SIGTERM ignored
    await run;
    expect(processExists(pid)).toBe(false);
    expect(Date.now() - interruptedAt).toBeGreaterThanOrEqual(sigkillAfterMs - 200);
    expect(Date.now() - interruptedAt).toBeLessThan(sigkillAfterMs + 3_000);
  }, 20_000);

  it("forwards a finished child's exit status", async () => {
    expect(await runChild(["-e", "process.exit(3)"], { env: process.env })).toEqual({ status: 3 });
    expect(await runChild(["-e", ""], { env: process.env })).toEqual({ status: 0 });
  });
});
