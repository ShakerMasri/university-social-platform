// Child processes of a test-database run (Vitest, the Playwright runner and the
// build, servers and browsers it starts). They run without blocking the event
// loop, so an interrupt is handled at once and can stop their whole process tree
// before this run removes its test databases.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";

const active = new Set<ChildProcess>();

/** Stops the child and everything it started. Only this run's own children. */
export function stopChildTree(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (process.platform === "win32") {
    // /T: the whole tree (build, test runner, web server, browsers); /F: at once.
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } else {
    // Started as its own process group (detached), so the group is the tree.
    const group = -child.pid;
    try { process.kill(group, "SIGTERM"); } catch { return; /* already gone */ }
    // A process that ignores SIGTERM is killed after a short grace period.
    const deadline = Date.now() + sigkillAfterMs;
    const timer = setInterval(() => {
      try { process.kill(group, 0); } catch { clearInterval(timer); return; } // the whole group is gone
      if (Date.now() < deadline) return;
      try { process.kill(group, "SIGKILL"); } catch { /* gone meanwhile */ }
      clearInterval(timer);
    }, 100);
  }
}

/** Linux/macOS: how long the process group gets after SIGTERM before SIGKILL. */
export const sigkillAfterMs = 3000;

export function stopAllChildren() {
  for (const child of active) stopChildTree(child);
}

export type ChildResult = { status: number | null; error?: Error };

/** Runs a Node script; output is forwarded as it arrives. */
export function runChild(args: string[], options: { env: NodeJS.ProcessEnv; inheritStdio?: boolean }): Promise<ChildResult> {
  return new Promise(accept => {
    const child = spawn(process.execPath, args, {
      env: options.env, windowsHide: true, detached: process.platform !== "win32",
      stdio: options.inheritStdio ? "inherit" : ["ignore", "pipe", "pipe"],
    });
    active.add(child);
    child.stdout?.on("data", chunk => process.stdout.write(chunk));
    child.stderr?.on("data", chunk => process.stderr.write(chunk));
    child.once("error", error => { active.delete(child); accept({ status: null, error }); });
    child.once("close", status => { active.delete(child); accept({ status }); });
  });
}
