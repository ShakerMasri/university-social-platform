// One test-database run at a time. The lock records the process that took it; a
// lock whose process no longer exists, or whose process id now belongs to a
// program other than this tool (a force-killed run), is stale and is replaced,
// so it can never block later runs.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";

export type RunLock = { pid: number; startedAt: string; command: string };

/**
 * Commands of tools/database/local.mts that create test databases. They hold the
 * run lock, and only while it is held does local.mts handle Ctrl+C itself
 * (interrupts.ts). Manual QA keeps its own Ctrl+C handling: when it starts
 * taking the lock (Stage 8 checkpoint (c)), it must do so without those handlers.
 */
export const lockedCommands: ReadonlySet<string> = new Set(["migrate", "preview-check", "development-check", "review", "feed-test",
  "feed-browser", "test", "evidence-test", "evidence-questions", "evidence-evaluate", "evidence-query-experiment",
  "evidence-query-holdout", "evidence-ranking", "evidence-ranking-security", "evidence-ranking-holdout",
  "evidence-comment-selection", "identity-browser", "zoom-browser", "components-browser", "shell-browser", "focus-browser",
  "messaging-browser", "guard-check", "clean-tests-remove"]);

export function processExists(pid: number) {
  try { process.kill(pid, 0); return true; }
  catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return !!error && typeof error === "object" && "code" in error && error.code === "EPERM";
  }
}

/** The full command line of a running process, or null if it cannot be read. Read-only. */
export function commandLine(pid: number): string | null {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const result = process.platform === "win32"
    ? spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: "utf8", windowsHide: true, timeout: 10000 })
    : spawnSync("ps", ["-o", "args=", "-p", String(pid)], { encoding: "utf8", timeout: 10000 });
  const line = result.error || result.status !== 0 ? "" : result.stdout.trim();
  return line || null;
}

export type ProcessLookup = { exists?: (pid: number) => boolean; commandLine?: (pid: number) => string | null };

const runCommand = /(?:^|[\s"'\\/])tools[\\/]database[\\/]local\.mts(?:["'\s]|$)/;

/**
 * Live while the lock's process still runs this tool. A missing process, or a
 * reused id now running another program, is stale. An unreadable command
 * counts as live: refusing is the safe side.
 */
export function lockIsLive(lock: RunLock, lookup: ProcessLookup = {}) {
  if (!(lookup.exists ?? processExists)(lock.pid)) return false;
  const command = (lookup.commandLine ?? commandLine)(lock.pid);
  return command === null || runCommand.test(command);
}

function parseRunLock(raw: string): RunLock {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { value = null; }
  const lock = value as RunLock | null;
  if (!lock || typeof lock !== "object" || !Number.isInteger(lock.pid) || lock.pid <= 0 ||
    typeof lock.startedAt !== "string" || typeof lock.command !== "string" || raw.length > 1024) {
    throw new Error("The test-database run lock is malformed; inspect it before removing it");
  }
  return lock;
}

export type RunLockState = { state: "free" } | { state: "live" | "stale"; lock: RunLock };

function isCode(error: unknown, code: string) {
  return !!error && typeof error === "object" && "code" in error && error.code === code;
}

export function readRunLock(path: string, lookup: ProcessLookup = {}): RunLockState {
  let raw: string;
  try { raw = readFileSync(path, "utf8"); }
  catch (error) {
    if (isCode(error, "ENOENT")) return { state: "free" };
    throw error;
  }
  const lock = parseRunLock(raw);
  return { state: lockIsLive(lock, lookup) ? "live" : "stale", lock };
}

export function describeRunLock(lock: RunLock) {
  return `process ${lock.pid}, ${lock.command}, started ${lock.startedAt}`;
}

/** What to print when a lock is refused as live: where it is, and how to check and remove it. */
export function liveLockHint(path: string, lock: RunLock, platform: NodeJS.Platform = process.platform) {
  const check = platform === "win32"
    ? `powershell -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${lock.pid}').CommandLine"`
    : `ps -o args= -p ${lock.pid}`;
  const remove = platform === "win32" ? `del "${path}"` : `rm "${path}"`;
  return `Lock file: ${path}. If no test-database run is going, check process ${lock.pid} with: ${check}. ` +
    `Only if that is not tools/database/local.mts, remove the lock with: ${remove}`;
}

/**
 * Removes the stale lock that was read, never one another run took meanwhile:
 * the file is first renamed to a unique name (only one process can win that),
 * then its content is compared with what was read. A lock that changed in
 * between is put back. Returns whether the stale lock was removed.
 */
function removeStaleLock(path: string, raw: string) {
  const aside = `${path}.stale-${process.pid}-${randomBytes(4).toString("hex")}`;
  try { renameSync(path, aside); }
  catch (error) {
    if (isCode(error, "ENOENT")) return false; // another process removed it first
    throw error;
  }
  const moved = readFileSync(aside, "utf8");
  if (moved === raw) { unlinkSync(aside); return true; }
  // Another run's fresh lock was moved by mistake: restore it unless a third run
  // has taken the path since, and never overwrite that one.
  try { writeFileSync(path, moved, { flag: "wx", mode: 0o600 }); unlinkSync(aside); }
  catch (error) {
    if (!isCode(error, "EEXIST")) throw error;
    throw new Error(`Several test-database runs started at the same time; inspect ${path} and ${aside}`, { cause: error });
  }
  return false;
}

/** Takes the lock, replacing a stale one. Returns a release function. */
export function acquireRunLock(path: string, command: string, options: ProcessLookup & {
  pid?: number; now?: () => Date; log?: (message: string) => void;
} = {}) {
  const pid = options.pid ?? process.pid;
  const content = JSON.stringify({ pid, startedAt: (options.now ?? (() => new Date()))().toISOString(), command } satisfies RunLock);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      writeFileSync(path, content, { flag: "wx", mode: 0o600 });
      return () => releaseRunLock(path, content);
    } catch (error) {
      if (!isCode(error, "EEXIST")) throw error;
    }
    let raw: string;
    try { raw = readFileSync(path, "utf8"); }
    catch (error) {
      if (isCode(error, "ENOENT")) continue; // released meanwhile: try again
      throw error;
    }
    const lock = parseRunLock(raw);
    if (lockIsLive(lock, options)) {
      throw new Error(`Another test-database run is active (${describeRunLock(lock)}); wait for it to finish. ${liveLockHint(path, lock)}`);
    }
    if (removeStaleLock(path, raw)) {
      (options.log ?? console.log)(`Replaced a stale test-database run lock (${describeRunLock(lock)}; that process no longer runs this tool)`);
    }
  }
  throw new Error("Could not take the test-database run lock; another run started at the same time");
}

function releaseRunLock(path: string, content: string) {
  // Never remove a lock that another run now holds.
  try { if (readFileSync(path, "utf8") === content) unlinkSync(path); }
  catch (error) { if (!isCode(error, "ENOENT")) throw error; }
}
