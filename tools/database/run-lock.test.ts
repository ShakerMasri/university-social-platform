import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acquireRunLock, liveLockHint, lockIsLive, processExists, readRunLock, type ProcessLookup } from "./run-lock";

let directory: string, path: string;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), "usp-run-lock-")); path = join(directory, "run.lock"); });
afterEach(() => rmSync(directory, { recursive: true, force: true }));

const now = () => new Date("2026-12-08T10:00:00.000Z");
const quiet = () => {};
const runCommand = String.raw`"C:\node.exe" tools/database/local.mts test`;
// Synthetic process table: these ids exist and run this tool.
const running = (...pids: number[]): ProcessLookup => ({ exists: pid => pids.includes(pid), commandLine: () => runCommand });
const lockContent = (pid: number, command = "test") => JSON.stringify({ pid, startedAt: now().toISOString(), command });

describe("test-database run lock", () => {
  it("records the process, start time and command, and release removes it", () => {
    const logged: string[] = [];
    const release = acquireRunLock(path, "test", { pid: 4242, now, ...running(), log: m => logged.push(m) });
    expect(logged).toEqual([]); // log is called only when a stale lock is replaced (local.mts relies on this)
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ pid: 4242, startedAt: "2026-12-08T10:00:00.000Z", command: "test" });
    expect(readRunLock(path, running(4242))).toEqual({ state: "live", lock: { pid: 4242, startedAt: "2026-12-08T10:00:00.000Z", command: "test" } });
    release();
    expect(existsSync(path)).toBe(false);
    expect(readRunLock(path)).toEqual({ state: "free" });
  });

  it("refuses while the process holding the lock still runs this tool, and says where the lock is and how to check it", () => {
    acquireRunLock(path, "test", { pid: 4242, now, ...running() });
    const attempt = () => acquireRunLock(path, "shell-browser", { pid: 5151, ...running(4242) });
    expect(attempt).toThrow(/Another test-database run is active \(process 4242, test/);
    expect(attempt).toThrow(`Lock file: ${path}`);
    expect(attempt).toThrow(/check process 4242 with: /);
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(4242);
  });

  it("replaces a lock whose process no longer exists (a force-killed run)", () => {
    acquireRunLock(path, "test", { pid: 4242, now, ...running() });
    const messages: string[] = [];
    expect(readRunLock(path, running()).state).toBe("stale");
    const release = acquireRunLock(path, "shell-browser", { pid: 5151, now, ...running(), log: m => messages.push(m) });
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ pid: 5151, command: "shell-browser" });
    expect(messages[0]).toMatch(/Replaced a stale test-database run lock \(process 4242/);
    release();
    expect(existsSync(path)).toBe(false);
    expect(readdirSync(directory)).toEqual([]); // no renamed copy left behind
  });

  it("treats a reused process id that now runs another program as stale", () => {
    writeFileSync(path, lockContent(4242));
    const reused: ProcessLookup = { exists: () => true, commandLine: () => String.raw`C:\Windows\explorer.exe` };
    expect(readRunLock(path, reused).state).toBe("stale");
    acquireRunLock(path, "test", { pid: 5151, ...reused, log: quiet });
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(5151);
    // Lookalike names are not this tool.
    expect(lockIsLive({ pid: 4242, startedAt: "", command: "test" }, { exists: () => true, commandLine: () => "node tools/database/local.mts.bak" })).toBe(false);
  });

  it("counts a lock as live when the process exists but its command cannot be read", () => {
    writeFileSync(path, lockContent(4242));
    expect(readRunLock(path, { exists: () => true, commandLine: () => null }).state).toBe("live");
    expect(() => acquireRunLock(path, "test", { pid: 5151, exists: () => true, commandLine: () => null })).toThrow(/Another test-database run is active/);
  });

  it("never removes a lock another run took after the stale one was read", () => {
    writeFileSync(path, lockContent(4242));
    const fresh = lockContent(6363, "shell-browser");
    // Between reading the stale lock and removing it, another run replaces it.
    const racing: ProcessLookup = {
      exists: pid => {
        if (pid === 4242) { writeFileSync(path, fresh); return false; }
        return pid === 6363;
      },
      commandLine: () => runCommand,
    };
    expect(() => acquireRunLock(path, "test", { pid: 5151, ...racing, log: quiet })).toThrow(/process 6363, shell-browser/);
    expect(readFileSync(path, "utf8")).toBe(fresh);
    expect(readdirSync(directory)).toEqual(["run.lock"]); // restored, no renamed copy left
  });

  it("does not release a lock another run took over", () => {
    const release = acquireRunLock(path, "test", { pid: 4242, now, ...running() });
    writeFileSync(path, lockContent(5151, "other"));
    release();
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(5151);
  });

  it("refuses a malformed lock instead of guessing", () => {
    writeFileSync(path, "not json");
    expect(() => acquireRunLock(path, "test", { ...running(), log: quiet })).toThrow(/malformed/);
    writeFileSync(path, JSON.stringify({ pid: -1, startedAt: "x", command: "test" }));
    expect(() => readRunLock(path)).toThrow(/malformed/);
  });

  it("gives the platform's commands to check the process and remove the lock", () => {
    const lock = { pid: 4242, startedAt: now().toISOString(), command: "test" };
    expect(liveLockHint(String.raw`C:\repo\.cache\m1b\run.lock`, lock, "win32")).toContain(String.raw`del "C:\repo\.cache\m1b\run.lock"`);
    expect(liveLockHint(String.raw`C:\repo\.cache\m1b\run.lock`, lock, "win32")).toContain("ProcessId=4242");
    expect(liveLockHint("/repo/.cache/m1b/run.lock", lock, "linux")).toContain('ps -o args= -p 4242');
    expect(liveLockHint("/repo/.cache/m1b/run.lock", lock, "linux")).toContain('rm "/repo/.cache/m1b/run.lock"');
  });

  it("detects whether a real process exists", () => {
    expect(processExists(process.pid)).toBe(true);
    // Windows and Linux process ids are far below this value.
    expect(processExists(2 ** 30)).toBe(false);
  });
});
