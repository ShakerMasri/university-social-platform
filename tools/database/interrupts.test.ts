import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { RunInterrupts, interruptSignals } from "./interrupts";
import { lockedCommands } from "./run-lock";

// Signals go to a private emitter, never to this test process.
function setup() {
  const target = new EventEmitter();
  const exit = vi.fn(), stopChildren = vi.fn(), log = vi.fn();
  const interrupts = new RunInterrupts({ stopChildren, exit, log, target });
  return { target, exit, stopChildren, log, interrupts };
}
const removed = /the test databases it created were removed/;

// Runs node with a preloaded probe that records each Ctrl+C-type signal
// listener added during the run, from an empty temporary project folder.
function probe(args: string[], inline = false) {
  const folder = mkdtempSync(join(tmpdir(), "usp-signal-probe-"));
  try {
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "university-social-platform" }));
    writeFileSync(join(folder, "compose.m1b.yaml"), "");
    const hook = join(folder, "probe.mjs");
    writeFileSync(hook, `const seen = [];
process.on("newListener", event => { if (["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"].includes(event)) seen.push(event); });
process.on("exit", () => { process.stdout.write(" SIGNAL-LISTENERS:" + JSON.stringify(seen) + " "); });
`);
    const script = inline ? args : [resolve(args[0]), ...args.slice(1)];
    const result = spawnSync(process.execPath, ["--import", pathToFileURL(hook).href, ...script], { cwd: folder, encoding: "utf8", windowsHide: true, timeout: 25_000 });
    const line = /SIGNAL-LISTENERS:(\[[^\]]*\])/.exec(result.stdout)?.[1];
    if (!line) throw new Error(`The probe did not report (status ${result.status}): ${result.stderr.slice(0, 500)}`);
    return { listeners: JSON.parse(line) as string[], stderr: result.stderr };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
const interrupted = new Error("Run interrupted (SIGINT)");

// A run shaped like local.mts → withRunLock() around a failing blocking step:
// handlers installed, the step (local.mts → execute(): spawnSync of psql or
// docker) is ended by the same Ctrl+C and fails, the removal of a record that
// never became ready runs without reaching the event loop, the handlers go in
// finally, then the closing line is printed as local.mts prints it.
const blockedRun = String.raw`import { spawnSync } from "node:child_process";
const { RunInterrupts } = await import(process.env.USP_INTERRUPTS_URL);
const interrupts = new RunInterrupts({ stopChildren: () => {}, exit: code => process.exit(code), log: message => console.error(message) });
async function withRunLock(run) {
  interrupts.install();
  try { return await interrupts.runToEnd(run); }
  finally { interrupts.uninstall(); }
}
try {
  await withRunLock(async () => {
    try {
      const [command, ...args] = JSON.parse(process.env.USP_SIGNAL_SENDER);
      const step = spawnSync(command, args, { encoding: "utf8", env: { ...process.env, USP_BLOCKED_PID: String(process.pid) } });
      if (step.status === 3) throw new Error("SENDER-REFUSED " + step.stderr.trim());
      throw new Error("Docker operation failed; no sensitive diagnostics printed");
    } finally {
      await interrupts.trackCleanup(async () => { console.error("Removed owned disposable database: usp_m1b_abcdef123456_test_0123456789ab"); });
    }
  });
} catch (error) {
  const outcome = interrupts.outcome(error, []);
  console.error(outcome.message);
  process.exitCode = outcome.exitCode;
}
`;
// Windows: the launcher runs in a hidden console of its own (started with
// windowsHide and piped output). A process inherits "ignore Ctrl+C" from its
// parent, as test runners' children often do, so it starts the blocked run with
// Ctrl+C handling switched on, then ignores the Ctrl+C itself and relays the
// run's output and exit code.
const launchWithCtrlC = String.raw`Add-Type -Namespace UspSignalTest -Name Launcher -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);
'@
[void][UspSignalTest.Launcher]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $false)
$env:USP_LAUNCHER_PID = $PID
$start = New-Object System.Diagnostics.ProcessStartInfo
$start.FileName = $env:USP_NODE
$start.Arguments = '"' + $env:USP_BLOCKED_RUN + '"'
$start.UseShellExecute = $false
$start.RedirectStandardError = $true
$run = [System.Diagnostics.Process]::Start($start)
[void][UspSignalTest.Launcher]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
$output = $run.StandardError.ReadToEnd()
$run.WaitForExit()
[Console]::Error.Write($output)
exit $run.ExitCode
`;
// Windows: one console Ctrl+C, sent while the blocked run waits for this script.
// It refuses (exit 3) unless the console holds exactly the launcher, the blocked
// run and itself, so the Ctrl+C can never reach the test runner or a terminal.
// It ignores the Ctrl+C itself and exits 1 once the run has had time to get it.
const sendConsoleCtrlC = String.raw`Add-Type -Namespace UspSignalTest -Name Console -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint GetConsoleProcessList(uint[] list, uint count);
[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);
[DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint ctrlEvent, uint processGroupId);
'@
$list = New-Object 'uint32[]' 16
$count = [UspSignalTest.Console]::GetConsoleProcessList($list, 16)
$attached = (@($list | Select-Object -First ([int]$count) | ForEach-Object { [int]$_ }) | Sort-Object) -join ','
$expected = (@([int]$env:USP_LAUNCHER_PID, [int]$env:USP_BLOCKED_PID, $PID) | Sort-Object) -join ','
if ($count -lt 1 -or $count -gt 16 -or $attached -ne $expected) { [Console]::Error.WriteLine("console processes: $attached"); exit 3 }
[void][UspSignalTest.Console]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
[void][UspSignalTest.Console]::GenerateConsoleCtrlEvent(0, 0)
Start-Sleep -Milliseconds 1500
exit 1
`;
function interruptedFailingStep() {
  const folder = mkdtempSync(join(tmpdir(), "usp-blocked-interrupt-"));
  try {
    const run = join(folder, "blocked-run.mjs");
    writeFileSync(run, blockedRun);
    const powershell = (script: string, source: string) => {
      writeFileSync(join(folder, script), source);
      return ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", join(folder, script)];
    };
    const windows = process.platform === "win32";
    // Elsewhere: a real SIGINT to the blocked run, from the step it waits for.
    const sender = windows ? powershell("send-ctrl-c.ps1", sendConsoleCtrlC)
      : [process.execPath, "-e", "process.kill(process.ppid, 'SIGINT'); setTimeout(() => process.exit(1), 300);"];
    const [command, ...args] = windows ? powershell("launch.ps1", launchWithCtrlC) : [process.execPath, run];
    const result = spawnSync(command, args, {
      cwd: folder, encoding: "utf8", windowsHide: true, timeout: 50_000,
      env: {
        ...process.env, USP_NODE: process.execPath, USP_BLOCKED_RUN: run,
        USP_INTERRUPTS_URL: pathToFileURL(resolve("tools/database/interrupts.ts")).href, USP_SIGNAL_SENDER: JSON.stringify(sender),
      },
    });
    return { status: result.status, stderr: result.stderr, lines: result.stderr.trim().split(/\r?\n/) };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

// One top-level function of local.mts, whatever its line endings: a Windows
// checkout (core.autocrlf=true) turns the file into CRLF. Every source check runs
// on both, so an LF-only pattern fails here on any machine.
const localSource = () => readFileSync("tools/database/local.mts", "utf8");
const lineEndings = (source: string) => [["LF", source.replace(/\r\n/g, "\n")], ["CRLF", source.replace(/\r?\n/g, "\r\n")]] as const;
const functionSource = (source: string, name: string) => new RegExp(`async function ${name}\\b[\\s\\S]*?\\r?\\n}\\r?\\n`).exec(source)?.[0] ?? "";

describe("the closing message after an interrupt", () => {
  it("says the test databases were removed only when every cleanup finished and nothing is left", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    await interrupts.trackCleanup(async () => {});
    await interrupts.trackCleanup(async () => {});
    expect(interrupts.outcome(interrupted, [])).toEqual({ message: expect.stringMatching(removed), exitCode: 130, isError: false });
  });

  it("does not say removed when a cleanup failed, and shows the real error", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    await interrupts.trackCleanup(async () => {});
    const failure = new Error("Test database cleanup incomplete (usp_m1b_x_test_0123456789ab); check with npm run db:clean-tests");
    await expect(interrupts.trackCleanup(async () => { throw failure; })).rejects.toBe(failure);
    const outcome = interrupts.outcome(failure, ["usp_m1b_x_test_0123456789ab"]);
    expect(outcome.message).not.toMatch(removed);
    expect(outcome.message).toContain("Test database cleanup incomplete (usp_m1b_x_test_0123456789ab)");
    expect(outcome).toMatchObject({ exitCode: 130, isError: true });
    // Even if the manifest no longer listed it, a failed cleanup is never "removed".
    expect(interrupts.outcome(failure, []).message).not.toMatch(removed);
  });

  it("does not say removed when no cleanup ran", () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    const outcome = interrupts.outcome(interrupted, []);
    expect(outcome.message).not.toMatch(removed);
    expect(outcome.message).toMatch(/before any test database cleanup ran: Run interrupted \(SIGINT\)\. Check for leftovers with npm run db:clean-tests/);
    expect(outcome.isError).toBe(true);
  });

  it("does not say removed when a cleanup started but never finished", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    void interrupts.trackCleanup(() => new Promise<void>(() => {})); // still running
    expect(interrupts.outcome(interrupted, []).message).not.toMatch(removed);
  });

  it("does not say removed when this run's records are still in the manifest, or that is unknown", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    await interrupts.trackCleanup(async () => {});
    expect(interrupts.outcome(interrupted, ["usp_m1b_x_test_0123456789ab"]).message).not.toMatch(removed);
    expect(interrupts.outcome(interrupted, null).message).not.toMatch(removed);
  });

  it("reports an ordinary failure as itself, without the interrupt wording, and hides connection strings", async () => {
    const { interrupts } = setup();
    await interrupts.trackCleanup(async () => {});
    expect(interrupts.outcome(new Error("Disposable PostgreSQL tests failed"), [])).toEqual({ message: "Disposable PostgreSQL tests failed", exitCode: 1, isError: true });
    expect(interrupts.outcome(new Error("postgresql://user:secret@127.0.0.1/db"), []).message).toBe("Local database operation failed");
  });
});

describe("a Ctrl+C after the run's last checkpoint", () => {
  it("still ends the run as interrupted, with the closing line, when it lands during the final cleanup", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    // The run's own last step: its cleanup, during which Ctrl+C arrives; nothing checks afterwards.
    const error = await interrupts.runToEnd(async () => { await interrupts.trackCleanup(async () => { target.emit("SIGINT"); }); return "done"; })
      .then(() => null, (failure: unknown) => failure);
    expect(error).toEqual(interrupted);
    expect(interrupts.outcome(error, [])).toEqual({ message: expect.stringMatching(removed), exitCode: 130, isError: false });
  });

  it("a real Ctrl+C during a blocking step that then fails (like CREATE DATABASE) still ends with the interrupt line and exit code 130 (real process)", () => {
    const run = interruptedFailingStep();
    expect(run.stderr).not.toContain("SENDER-REFUSED");
    expect(run.lines.some(line => line.startsWith("Interrupted (SIGINT): stopping"))).toBe(true);
    expect(run.lines).toContain("Removed owned disposable database: usp_m1b_abcdef123456_test_0123456789ab");
    expect(run.lines.at(-1)).toBe("Run stopped by interrupt (SIGINT); the test databases it created were removed.");
    expect(run.status).toBe(130);
  }, 60_000);

  it("returns the run's result when no signal arrived", async () => {
    const { interrupts } = setup();
    interrupts.install();
    await expect(interrupts.runToEnd(async () => "done")).resolves.toBe("done");
  });

  it("db:clean-tests:remove's shape: a removal that ran after Ctrl+C and failed is not 'before any cleanup ran'", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    const failure = new Error("Some leftovers were refused and kept: usp_m1b_x_test_0123456789ab");
    const error = await interrupts.runToEnd(() => interrupts.trackCleanup(async () => { throw failure; })).catch((caught: unknown) => caught);
    const outcome = interrupts.outcome(error, []);
    expect(outcome.message).toContain("Some leftovers were refused and kept");
    expect(outcome.message).not.toMatch(/before any test database cleanup ran/);
    expect(outcome.message).not.toMatch(removed);
  });

  it("db:clean-tests:remove's shape: a list finished after Ctrl+C says to check for leftovers, never 'removed'", async () => {
    const { target, interrupts } = setup();
    interrupts.install();
    const error = await interrupts.runToEnd(() => interrupts.trackCleanup(async () => { target.emit("SIGINT"); await interrupts.stopIfInterrupted(); }))
      .catch((caught: unknown) => caught);
    const outcome = interrupts.outcome(error, []);
    expect(outcome.message).toMatch(/Check for leftovers with npm run db:clean-tests/);
    expect(outcome.message).not.toMatch(/before any test database cleanup ran/);
    expect(outcome.message).not.toMatch(removed);
  });

  it.each(lineEndings(localSource()))("local.mts ends the outermost locked run through runToEnd(), and db:clean-tests:remove tracks its removals (%s line endings)", (_ending, source) => {
    expect(functionSource(source, "withRunLock")).toContain("runLockDepth === 1 ? await interrupts.runToEnd(run) : await run()");
    const cleanTests = functionSource(source, "cleanTests");
    expect(cleanTests.match(/removeTestDatabase\(/g)).toHaveLength(1);
    expect(cleanTests).toMatch(/await interrupts\.trackCleanup\(async \(\) => \{[\s\S]*?removeTestDatabase\(m, record\)[\s\S]*?Some leftovers were refused and kept[\s\S]*?await stopIfInterrupted\(\);\s*\}\);/);
  });
});

describe("who handles Ctrl+C", () => {
  it("a locked run: the first signal stops the children, the second exits at once", () => {
    const { target, exit, stopChildren, interrupts } = setup();
    interrupts.install();
    target.emit("SIGINT");
    expect(stopChildren).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
    target.emit("SIGINT");
    expect(exit).toHaveBeenCalledWith(130);
  });

  it("uninstall removes every handler, so a later Ctrl+C is not taken over", () => {
    const { target, exit, interrupts } = setup();
    interrupts.install();
    for (const signal of interruptSignals) expect(target.listenerCount(signal)).toBe(1);
    interrupts.uninstall();
    for (const signal of interruptSignals) expect(target.listenerCount(signal)).toBe(0);
    target.emit("SIGINT"); target.emit("SIGINT");
    expect(exit).not.toHaveBeenCalled();
  });

  it("no qa:manual or Feed QA command holds the run lock, so local.mts never installs its handlers there", () => {
    const scripts = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts;
    const manual = Object.entries(scripts).filter(([name]) => name.startsWith("qa:"));
    expect(manual.map(([name]) => name)).toContain("qa:manual");
    for (const [name, script] of manual) {
      const command = /tools\/database\/local\.mts ([a-z-]+)/.exec(script)?.[1];
      if (command) expect(lockedCommands.has(command), `${name} → ${command}`).toBe(false);
    }
  });

  it.each(lineEndings(localSource()))("local.mts installs its handlers only inside withRunLock() (%s line endings)", (_ending, source) => {
    expect(source.match(/interrupts\.install\(\)/g)).toHaveLength(1);
    expect(source).not.toMatch(/process\.(?:on|once)\(\s*["'`]?SIG|process\.(?:on|once)\(signal/);
    const withRunLock = functionSource(source, "withRunLock");
    expect(withRunLock).toContain("interrupts.install()");
    expect(withRunLock).toContain("interrupts.uninstall()");
  });

  // The real local.mts, started with each qa:manual command in an empty folder
  // (a stub package.json and Compose file, no manifest: it stops at reading the
  // manifest and never reaches Docker or the real setup). A preloaded probe lists
  // every signal listener the process adds. local.mts's handler is what exits on
  // a second Ctrl+C; with none, manual-session.mts's own handler (it only records
  // the stop request) is the only one, so its cleanup runs to the end.
  it.each(["manual-qa", "manual-qa-status", "manual-qa-stop"])("a second Ctrl+C during qa:manual cannot cut its cleanup short: local.mts %s adds no signal listener (real process)", (command) => {
    const run = probe(["tools/database/local.mts", command]);
    expect(run.stderr).toMatch(/manifest\.json/); // reached the command, then stopped at the missing manifest
    expect(run.listeners).toEqual([]);
  }, 30_000);

  it("the probe does see a signal listener when one is added", () => {
    expect(probe(["-e", "process.on('SIGINT', () => {})"], true).listeners).toEqual(["SIGINT"]);
  }, 30_000);
});
