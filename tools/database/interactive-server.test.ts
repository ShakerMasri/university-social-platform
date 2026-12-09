import { spawn, type SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { firstStopLine, interruptedBeforeReadyLine, runInteractiveServer, secondStopLine, windowsCtrlCExitCode } from "./interactive-server";

class FakeServer extends EventEmitter {
  pid = 4242;
  kill = vi.fn<(signal: NodeJS.Signals) => boolean>(() => true);
}
// Signals go to a private emitter, never to this test process.
// `ready`: whether the server's control file exists (default: it does).
function setup(platform: NodeJS.Platform = "win32", ready = vi.fn(() => true)) {
  const target = new EventEmitter(), server = new FakeServer();
  const start = vi.fn<(args: readonly string[], options: SpawnOptions) => FakeServer>(() => server);
  const log = vi.fn(), exit = vi.fn();
  const running = runInteractiveServer(["tools/identity/preview-server.mts", "dev"], { NODE_ENV: "development" }, ready, { start, target, platform, log, exit });
  return { target, server, start, log, exit, running };
}
const ended = (status: number | null, signal: NodeJS.Signals | null = null) => ({ pid: 4242, status, signal, interruptedBeforeReady: false });

describe("runInteractiveServer()", () => {
  it("starts the server in this console: same arguments and environment, inherited output, not detached", async () => {
    const { start, server, running } = setup();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0][0]).toEqual(["tools/identity/preview-server.mts", "dev"]);
    expect(start.mock.calls[0][1]).toStrictEqual({ stdio: "inherit", windowsHide: true, env: { NODE_ENV: "development" } });
    server.emit("exit", 0, null);
    await expect(running).resolves.toEqual(ended(0));
  });

  it("the first Ctrl+C is logged and leaves the server to finish its stop; its exit code is returned", async () => {
    const { target, server, log, exit, running } = setup();
    target.emit("SIGINT");
    expect(log).toHaveBeenCalledWith(firstStopLine);
    expect(exit).not.toHaveBeenCalled();
    expect(server.kill).not.toHaveBeenCalled(); // Windows: the console's Ctrl+C reached it; kill() would end it at once
    server.emit("exit", 0, null);
    await expect(running).resolves.toEqual(ended(0));
  });

  it("a second Ctrl+C exits at once with 130", () => {
    const { target, server, log, exit } = setup();
    target.emit("SIGINT"); target.emit("SIGINT");
    expect(log.mock.calls).toEqual([[firstStopLine], [secondStopLine]]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(130);
    expect(server.kill).not.toHaveBeenCalled();
  });

  it.each(["linux", "darwin"] as const)("%s: the first Ctrl+C also sends the server SIGTERM, once", (platform) => {
    const { target, server } = setup(platform);
    target.emit("SIGINT");
    expect(server.kill.mock.calls).toEqual([["SIGTERM"]]);
    target.emit("SIGINT");
    expect(server.kill).toHaveBeenCalledTimes(1);
  });

  it("a SIGTERM that cannot be sent (the server just ended) is not an error", () => {
    const { target, server, log } = setup("linux");
    server.kill.mockImplementation(() => { throw new Error("kill EINVAL"); });
    expect(() => target.emit("SIGINT")).not.toThrow();
    expect(log).toHaveBeenCalledWith(firstStopLine);
  });

  it("once the server exits, its Ctrl+C handler is gone", async () => {
    const { target, server, log, exit, running } = setup();
    expect(target.listenerCount("SIGINT")).toBe(1);
    server.emit("exit", 1, null);
    await expect(running).resolves.toEqual(ended(1));
    expect(target.listenerCount("SIGINT")).toBe(0);
    target.emit("SIGINT");
    expect(log).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("a server that cannot start returns the error, once, without its handler", async () => {
    const { target, server, running } = setup();
    const failure = new Error("spawn failed");
    server.emit("error", failure);
    server.emit("exit", null, null);
    await expect(running).resolves.toEqual({ ...ended(null), error: failure });
    expect(target.listenerCount("SIGINT")).toBe(0);
  });
});

describe("Ctrl+C before the server is ready: an interrupt, not a failure", () => {
  const notReady = () => vi.fn(() => false);
  it("Windows: the server ended by that Ctrl+C, with no control file", async () => {
    const { target, server, running } = setup("win32", notReady());
    target.emit("SIGINT");
    server.emit("exit", windowsCtrlCExitCode, null);
    await expect(running).resolves.toMatchObject({ status: windowsCtrlCExitCode, interruptedBeforeReady: true });
  });

  it("also when the server's end is handled before this process's own Ctrl+C event", async () => {
    const windows = setup("win32", notReady());
    windows.server.emit("exit", windowsCtrlCExitCode, null);
    await expect(windows.running).resolves.toMatchObject({ interruptedBeforeReady: true });
    const linux = setup("linux", notReady());
    linux.server.emit("exit", null, "SIGINT");
    await expect(linux.running).resolves.toMatchObject({ signal: "SIGINT", interruptedBeforeReady: true });
  });

  it("Linux/macOS: ended by the SIGTERM sent on that Ctrl+C", async () => {
    const { target, server, running } = setup("linux", notReady());
    target.emit("SIGINT");
    server.emit("exit", null, "SIGTERM");
    await expect(running).resolves.toMatchObject({ interruptedBeforeReady: true });
  });

  it("not after the server was ready: a stop that fails is a failure", async () => {
    const { target, server, running } = setup("win32"); // control file present
    target.emit("SIGINT");
    server.emit("exit", 1, null);
    await expect(running).resolves.toEqual(ended(1));
  });

  it("not without a Ctrl+C: a server that fails while starting is a failure", async () => {
    const { server, running } = setup("win32", notReady());
    server.emit("exit", 1, null);
    await expect(running).resolves.toEqual(ended(1));
  });

  it("not when the server still ended normally, or could not start", async () => {
    const normal = setup("win32", notReady());
    normal.target.emit("SIGINT");
    normal.server.emit("exit", 0, null);
    await expect(normal.running).resolves.toEqual(ended(0));
    const failed = setup("win32", notReady());
    failed.target.emit("SIGINT");
    failed.server.emit("error", new Error("spawn failed"));
    await expect(failed.running).resolves.toMatchObject({ interruptedBeforeReady: false });
  });
});

// --- A real Ctrl+C, a real parent and a fake server ---------------------------
// The parent is shaped like local.mts → preview(): it waits for the server
// through runInteractiveServer(), then prints its last line. The fake server is
// shaped like tools/identity/server.mts: a control file, stopOnce() for SIGINT
// and SIGTERM, a stop that takes 1.5 s, then the file is removed and it prints
// its "stopped" line. Unlike server.mts its handlers stay for a second press, so
// a second Ctrl+C must end the parent, not this server first. Once ready, it has
// the Ctrl+C sent: on Windows by a console sender (below), elsewhere to its own
// process group, which must be the parent's (the test starts the parent
// detached), so the signal can never reach the test runner.
const parentScript = String.raw`import { existsSync } from "node:fs";
const { runInteractiveServer, interruptedBeforeReadyLine } = await import(process.env.USP_INTERACTIVE_URL);
const result = await runInteractiveServer([process.env.USP_FAKE_SERVER], process.env, () => existsSync(process.env.USP_CONTROL_FILE));
if (result.interruptedBeforeReady) { console.error(interruptedBeforeReadyLine); process.exitCode = 130; }
else { console.error("PARENT-DONE status=" + result.status); process.exitCode = result.error || result.status !== 0 ? 1 : 0; }
`;
const fakeServerScript = String.raw`import { spawn } from "node:child_process";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
const { stopOnce } = await import(process.env.USP_STOP_ONCE_URL);
const file = process.env.USP_CONTROL_FILE;
// "starting": the Ctrl+C comes before the control file and the handlers, like a
// Ctrl+C while server.mts still prepares Next.js; Node's default then ends it.
const starting = process.env.USP_SERVER_STATE === "starting";
const requestStop = stopOnce(async () => {
  console.error("FAKE-SERVER-STOPPING");
  await new Promise(accept => setTimeout(accept, 1500));
  unlinkSync(file);
  console.error("FAKE-SERVER-STOPPED");
  process.exit(0);
}, () => { console.error("FAKE-SERVER-STOP-FAILED"); process.exit(1); });
if (!starting) {
  writeFileSync(file, "fake control file", { flag: "wx" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { console.error("FAKE-SERVER-REQUEST " + signal); requestStop(); });
}
const refuse = reason => { console.error("SENDER-REFUSED " + reason); process.exit(3); };
setTimeout(() => refuse("no Ctrl+C arrived"), 30000);
const presses = Number(process.env.USP_PRESSES);
if (process.platform === "win32") {
  const sender = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", process.env.USP_SENDER], {
    stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, USP_PARENT_PID: String(process.ppid), USP_SERVER_PID: String(process.pid) },
  });
  sender.once("exit", code => { if (code === 3) refuse("console check"); });
} else {
  const group = Number(readFileSync("/proc/self/stat", "utf8").replace(/^.*\) /s, "").split(" ")[2]);
  if (group !== process.ppid) refuse("process group " + group + " is not the parent's");
  for (let press = 0; press < presses; press++) setTimeout(() => process.kill(0, "SIGINT"), press * 300);
}
console.error(starting ? "FAKE-SERVER-STARTING" : "FAKE-SERVER-READY");
`;
// Windows: the launcher runs in a hidden console of its own (started with
// windowsHide and piped output). A process inherits "ignore Ctrl+C" from its
// parent, as test runners' children often do, so it starts the parent with
// Ctrl+C handling switched on, then ignores the Ctrl+C itself and relays the
// output and exit code. (The same approach as interrupts.test.ts.)
const launchWithCtrlC = String.raw`Add-Type -Namespace UspServerStopTest -Name Launcher -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);
'@
[void][UspServerStopTest.Launcher]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $false)
$env:USP_LAUNCHER_PID = $PID
$start = New-Object System.Diagnostics.ProcessStartInfo
$start.FileName = $env:USP_NODE
$start.Arguments = '"' + $env:USP_PARENT + '"'
$start.UseShellExecute = $false
$start.RedirectStandardError = $true
$run = [System.Diagnostics.Process]::Start($start)
[void][UspServerStopTest.Launcher]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
$output = $run.StandardError.ReadToEnd()
$run.WaitForExit()
[Console]::Error.Write($output)
exit $run.ExitCode
`;
// Windows: the console Ctrl+C presses, 300 ms apart. It refuses (exit 3) unless
// the console holds exactly the launcher, the parent, the fake server and
// itself, so a Ctrl+C can never reach the test runner or a terminal.
const sendConsoleCtrlC = String.raw`Add-Type -Namespace UspServerStopTest -Name Console -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint GetConsoleProcessList(uint[] list, uint count);
[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);
[DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint ctrlEvent, uint processGroupId);
'@
$list = New-Object 'uint32[]' 16
$count = [UspServerStopTest.Console]::GetConsoleProcessList($list, 16)
$attached = (@($list | Select-Object -First ([int]$count) | ForEach-Object { [int]$_ }) | Sort-Object) -join ','
$expected = (@([int]$env:USP_LAUNCHER_PID, [int]$env:USP_PARENT_PID, [int]$env:USP_SERVER_PID, $PID) | Sort-Object) -join ','
if ($count -lt 1 -or $count -gt 16 -or $attached -ne $expected) { [Console]::Error.WriteLine("console processes: $attached"); exit 3 }
[void][UspServerStopTest.Console]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
for ($press = 0; $press -lt [int]$env:USP_PRESSES; $press++) {
  if ($press -gt 0) { Start-Sleep -Milliseconds 300 }
  [void][UspServerStopTest.Console]::GenerateConsoleCtrlEvent(0, 0)
}
Start-Sleep -Milliseconds 5000
exit 0
`;
type CtrlCRun = { status: number | null; lines: string[]; fileLeft: boolean };
async function pressCtrlC(presses: 1 | 2, serverState: "ready" | "starting" = "ready"): Promise<CtrlCRun> {
  const folder = mkdtempSync(join(tmpdir(), "usp-server-stop-"));
  const path = (name: string, source: string) => { const file = join(folder, name); writeFileSync(file, source); return file; };
  const controlFile = join(folder, "control.json");
  const env = {
    ...process.env, USP_NODE: process.execPath, USP_PRESSES: String(presses), USP_CONTROL_FILE: controlFile, USP_SERVER_STATE: serverState,
    USP_PARENT: path("parent.mjs", parentScript), USP_FAKE_SERVER: path("fake-server.mjs", fakeServerScript),
    USP_SENDER: path("send-ctrl-c.ps1", sendConsoleCtrlC),
    USP_INTERACTIVE_URL: pathToFileURL(resolve("tools/database/interactive-server.ts")).href,
    USP_STOP_ONCE_URL: pathToFileURL(resolve("tools/identity/stop-once.ts")).href,
  };
  const windows = process.platform === "win32";
  const child = windows
    ? spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path("launch.ps1", launchWithCtrlC)],
      { cwd: folder, env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] })
    : spawn(process.execPath, [env.USP_PARENT], { cwd: folder, env, detached: true, stdio: ["ignore", "ignore", "pipe"] });
  try {
    return await new Promise<CtrlCRun>((accept, reject) => {
      let stderr = "";
      child.stderr?.setEncoding("utf8");
      child.stderr?.on("data", (chunk: string) => { stderr += chunk; });
      const timer = setTimeout(() => reject(new Error(`No result in time: ${stderr.slice(0, 500)}`)), 50_000);
      child.once("error", error => { clearTimeout(timer); reject(error); });
      child.once("close", status => { clearTimeout(timer); accept({ status, lines: stderr.trim().split(/\r?\n/), fileLeft: existsSync(controlFile) }); });
    });
  } finally {
    // Linux: the parent's own group (it and the fake server), if anything is left of it.
    if (!windows && child.pid) { try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ } }
    rmSync(folder, { recursive: true, force: true });
  }
}
const realProcessPlatform = process.platform === "win32" || process.platform === "linux";
const count = (lines: string[], line: string) => lines.filter(entry => entry === line).length;

describe.runIf(realProcessPlatform)("a real Ctrl+C while the server runs (real processes)", () => {
  it("one press: the server finishes its 1.5 s stop and removes its file, then the parent ends with 0", async () => {
    const run = await pressCtrlC(1);
    expect(run.lines.filter(line => line.startsWith("SENDER-REFUSED"))).toEqual([]);
    expect(run.fileLeft).toBe(false);
    expect(count(run.lines, "FAKE-SERVER-STOPPING")).toBe(1);
    expect(count(run.lines, "FAKE-SERVER-STOPPED")).toBe(1);
    expect(run.lines.at(-1)).toBe("PARENT-DONE status=0");
    expect(run.status).toBe(0);
    expect(count(run.lines, firstStopLine)).toBe(1);
    // Linux: the group's SIGINT and the parent's SIGTERM both reached the server; it stopped once.
    expect(run.lines.includes("FAKE-SERVER-REQUEST SIGINT")).toBe(true);
    expect(run.lines.includes("FAKE-SERVER-REQUEST SIGTERM")).toBe(process.platform !== "win32");
  }, 60_000);

  it("two presses: the parent exits at once with 130, without waiting for the server's stop", async () => {
    const run = await pressCtrlC(2);
    expect(run.lines.filter(line => line.startsWith("SENDER-REFUSED"))).toEqual([]);
    expect(run.status).toBe(130);
    expect(count(run.lines, firstStopLine)).toBe(1);
    expect(count(run.lines, secondStopLine)).toBe(1);
    expect(run.lines.some(line => line.startsWith("PARENT-DONE"))).toBe(false);
    // Windows ends the server with the parent; elsewhere it may finish later, but only after the parent's line.
    const stopped = run.lines.indexOf("FAKE-SERVER-STOPPED");
    expect(stopped === -1 || stopped > run.lines.indexOf(secondStopLine)).toBe(true);
  }, 60_000);

  it("one press before the server is ready: an interrupt, the parent ends with 130", async () => {
    const run = await pressCtrlC(1, "starting");
    expect(run.lines.filter(line => line.startsWith("SENDER-REFUSED"))).toEqual([]);
    expect(run.lines.includes("FAKE-SERVER-STARTING")).toBe(true);
    expect(run.status).toBe(130);
    expect(run.lines.at(-1)).toBe(interruptedBeforeReadyLine);
    expect(run.lines.some(line => line.startsWith("FAKE-SERVER-REQUEST") || line.startsWith("PARENT-DONE"))).toBe(false);
    expect(run.fileLeft).toBe(false);
  }, 60_000);
});

// One top-level function of local.mts, whatever its line endings (a Windows
// checkout is CRLF), as in interrupts.test.ts.
const lineEndings = (source: string) => [["LF", source.replace(/\r\n/g, "\n")], ["CRLF", source.replace(/\r?\n/g, "\r\n")]] as const;
const functionSource = (source: string, name: string) => new RegExp(`async function ${name}\\b[\\s\\S]*?\\r?\\n}\\r?\\n`).exec(source)?.[0] ?? "";

describe("local.mts → preview()", () => {
  it.each(lineEndings(readFileSync("tools/database/local.mts", "utf8")))("starts the server only through runInteractiveServer(), after the locked migration review (%s line endings)", (_ending, source) => {
    const preview = functionSource(source, "preview");
    expect(preview).toMatch(/await runInteractiveServer\(\["tools\/identity\/preview-server\.mts", \.\.\.\(development \? \["dev"\] : \[\]\)\],[^;]*, \(\) => existsSync\(path\)\);/);
    // Ctrl+C before the server was ready: 130 with its line, before the failure check.
    const interrupted = preview.indexOf("if (result.interruptedBeforeReady) { console.error(interruptedBeforeReadyLine); process.exitCode = 130; return; }");
    expect(interrupted).toBeGreaterThan(-1);
    expect(interrupted).toBeLessThan(preview.indexOf("if (result.error || result.status !== 0) throw"));
    expect(source.match(/runInteractiveServer\(/g)).toHaveLength(1);
    // A blocking spawnSync() of the server would leave Ctrl+C to Node's default again.
    expect(source).not.toMatch(/spawnSync\([^;]*preview-server\.mts/);
    expect(preview.match(/withRunLock\(/g)).toHaveLength(1);
    expect(preview).toContain('await withRunLock(development ? "dev (migration review)" : "preview (migration review)", () => reviewMigration(m));');
    expect(preview.indexOf("withRunLock(")).toBeLessThan(preview.indexOf("runInteractiveServer("));
    expect(preview).toMatch(/finally \{ if \(existsSync\(path\)\) removePreviewControl\(path, record\.name, pid\); \}/);
  });
});
