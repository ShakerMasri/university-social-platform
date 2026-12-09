import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { image, type DatabaseRecord, type LocalManifest } from "./targets";

// Runs the real local.mts commands from an empty temporary project folder with a
// synthetic manifest (every path local.mts uses is relative to the working
// folder). A preloaded module answers local.mts's read-only `docker` calls from
// a fixed list; any other docker call fails and is reported, so no real
// container is ever inspected, started or stopped, and nothing outside the
// temporary folder is read or written. It also fakes the free-port check for
// the browser test port 3100 (local.mts → ensurePortFree()), so these tests
// never depend on that port.
const owner = "abcdef123456", project = `usp-m1b-${owner}`;
const container = `${project}-postgres`, volume = `${project}-data`, containerId = "d".repeat(64), port = 55499;
const endpoint = "npipe:////./pipe/dockerDesktopLinuxEngine";
const developmentName = `usp_m1b_${owner}_dev`, testName = `usp_m1b_${owner}_test_0123456789ab`;
const stopped = { Status: "exited", Running: false };

const fakeDocker = String.raw`import { createRequire, syncBuiltinESMExports } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const childProcess = require("node:child_process");
const answers = JSON.parse(readFileSync(new URL("./docker-answers.json", import.meta.url), "utf8"));
const realSpawnSync = childProcess.spawnSync;
childProcess.spawnSync = (command, args = [], options) => {
  if (command !== "docker") return realSpawnSync(command, args, options);
  const stdout = answers[args.join(" ")];
  if (typeof stdout !== "string") {
    process.stderr.write(" UNEXPECTED-DOCKER-CALL:" + args.join(" ") + " ");
    return { pid: 0, status: 1, signal: null, stdout: "", stderr: "", output: [null, "", ""] };
  }
  return { pid: 0, status: 0, signal: null, stdout, stderr: "", output: [null, stdout, ""] };
};
for (const name of ["spawn", "exec", "execFile", "execSync", "execFileSync", "fork"]) {
  const real = childProcess[name];
  childProcess[name] = (command, ...rest) => {
    if (typeof command === "string" && /(^|[\s\\/])docker(\.exe)?(\s|$)/.test(command)) throw new Error("UNEXPECTED-DOCKER-CALL via " + name);
    return real(command, ...rest);
  };
}
syncBuiltinESMExports();
// ensurePortFree(3100) listens on the port and closes it again: listen on any free port instead.
const net = require("node:net");
const realListen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (args[0] === 3100) args[0] = 0;
  else if (args[0] && typeof args[0] === "object" && args[0].port === 3100) args[0] = { ...args[0], port: 0 };
  return realListen.apply(this, args);
};
`;

function manifest(root: string, records: DatabaseRecord[]): LocalManifest {
  return {
    version: 1, root, owner, project, container, dockerContext: "desktop-linux", dockerEndpoint: endpoint, containerId, volume, image, port,
    migrationRole: `usp_m1b_${owner}_migrate`, migrationPassword: "b".repeat(64),
    runtimeRole: `usp_m1b_${owner}_runtime`, runtimePassword: "c".repeat(64),
    databases: [{ name: developmentName, kind: "development", ready: true }, ...records],
  };
}

// What `docker` prints for the calls in local.mts → localDocker(), verifyResources() and containerState().
function dockerAnswers(state: object): Record<string, string> {
  const labels = { "edu.usp.m1b.owner": owner, "com.docker.compose.project": project };
  return {
    "context show": "desktop-linux\n",
    "context inspect desktop-linux --format {{json .Endpoints.docker.Host}}": `${JSON.stringify(endpoint)}\n`,
    [`inspect --type container ${container}`]: JSON.stringify([{
      Id: containerId, Config: { Image: image, Labels: { ...labels, "com.docker.compose.service": "postgres" } },
      Mounts: [{ Type: "volume", Name: volume, Destination: "/var/lib/postgresql" }],
      HostConfig: { PortBindings: { "5432/tcp": [{ HostIp: "127.0.0.1", HostPort: String(port) }] } },
    }]),
    [`volume inspect ${volume}`]: JSON.stringify([{ Labels: labels }]),
    [`inspect --type container --format {{json .State}} ${container}`]: JSON.stringify(state),
  };
}

function runLocal(command: string, setup: { records: DatabaseRecord[]; state: object; browserRegistration?: object }) {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), "usp-local-command-")));
  try {
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "university-social-platform" }));
    writeFileSync(join(folder, "compose.m1b.yaml"), "");
    mkdirSync(join(folder, ".cache", "m1b"), { recursive: true });
    const manifestFile = join(folder, ".cache", "m1b", "manifest.json");
    const registrationFile = join(folder, ".cache", "m2-browser.json");
    writeFileSync(manifestFile, JSON.stringify(manifest(folder, setup.records), null, 2));
    if (setup.browserRegistration) writeFileSync(registrationFile, JSON.stringify(setup.browserRegistration));
    writeFileSync(join(folder, "docker-answers.json"), JSON.stringify(dockerAnswers(setup.state)));
    const hook = join(folder, "fake-docker.mjs");
    writeFileSync(hook, fakeDocker);
    const manifestBefore = readFileSync(manifestFile);
    const registrationBefore = existsSync(registrationFile) ? readFileSync(registrationFile) : null;
    const env = { ...process.env };
    delete env.DOCKER_HOST;
    const result = spawnSync(process.execPath, ["--import", pathToFileURL(hook).href, resolve("tools/database/local.mts"), command],
      { cwd: folder, env, encoding: "utf8", windowsHide: true, timeout: 25_000 });
    return {
      status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "",
      manifestUnchanged: readFileSync(manifestFile).equals(manifestBefore),
      registrationBefore, registrationAfter: existsSync(registrationFile) ? readFileSync(registrationFile) : null,
      runLockLeft: existsSync(join(folder, ".cache", "m1b", "run.lock")),
      testResultsCreated: existsSync(join(folder, "test-results")),
    };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

const leftover: DatabaseRecord = { name: testName, kind: "test", ready: true };
// A process id that has ended, so the registration is judged stale (if the id is
// reused, by another program, it is judged stale as well).
const endedPid = () => spawnSync(process.execPath, ["-e", ""]).pid;
const stoppedRefusal = `Leftover cleanup refused: the project database container ${container} is not running (status: exited); start it with npm run db:resume. Nothing was removed.`;

describe("local.mts → cleanTests() on a stopped container (real command, fake docker)", () => {
  it("db:clean-tests:remove refuses with leftovers before it removes a stale browser registration, and writes nothing", () => {
    const run = runLocal("clean-tests-remove", { records: [leftover], state: stopped, browserRegistration: { databaseName: testName, pid: endedPid() } });
    expect(run.stderr).not.toContain("UNEXPECTED-DOCKER-CALL");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(stoppedRefusal);
    expect(run.stdout).not.toContain("stale browser test registration");
    expect(run.registrationAfter).not.toBeNull();
    expect(run.registrationAfter!.equals(run.registrationBefore!)).toBe(true);
    expect(run.manifestUnchanged).toBe(true);
    expect(run.runLockLeft).toBe(false);
  }, 30_000);

  it("db:clean-tests (list only) refuses the same way and leaves the registration in place", () => {
    const run = runLocal("clean-tests", { records: [leftover], state: stopped, browserRegistration: { databaseName: testName, pid: endedPid() } });
    expect(run.stderr).not.toContain("UNEXPECTED-DOCKER-CALL");
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(stoppedRefusal);
    expect(run.stdout).not.toContain("stale browser test registration");
    expect(run.registrationAfter!.equals(run.registrationBefore!)).toBe(true);
    expect(run.manifestUnchanged).toBe(true);
  }, 30_000);

  it("with no test record, both commands still report no leftovers on a stopped container", () => {
    for (const command of ["clean-tests", "clean-tests-remove"]) {
      const run = runLocal(command, { records: [], state: stopped });
      expect(run.stderr).not.toContain("UNEXPECTED-DOCKER-CALL");
      expect(run.status).toBe(0);
      expect(run.stdout).toContain("No leftover test databases or records.");
      expect(run.stdout).not.toContain("Leftover cleanup refused");
      expect(run.manifestUnchanged).toBe(true);
      expect(run.runLockLeft).toBe(false);
    }
  }, 60_000);
});

describe("local.mts → identityBrowserGroup() on a stopped container (real command, fake docker)", () => {
  // The command checks port 3100 before registering; the harness fakes that
  // check. Port 3100 is held here during the run (or is already taken), so the
  // result cannot depend on it.
  it("test:e2e:zoom refuses before writing a record and creates no evidence folder", async () => {
    const holder = createServer();
    const held = await new Promise<boolean>(accept => { holder.once("error", () => accept(false)); holder.listen(3100, "127.0.0.1", () => accept(true)); });
    try {
      const run = runLocal("zoom-browser", { records: [], state: stopped });
      expect(run.stderr).not.toContain("UNEXPECTED-DOCKER-CALL");
      expect(run.stderr).not.toContain("port is occupied or reserved");
      expect(run.status).toBe(1);
      expect(run.stderr).toContain(`Refused: the project database container ${container} is not running (status: exited); start it with npm run db:resume. Nothing was written.`);
      expect(run.stdout).not.toContain("Focused EN/AR native zoom evidence");
      expect(run.testResultsCreated).toBe(false);
      expect(run.manifestUnchanged).toBe(true);
      expect(run.runLockLeft).toBe(false);
    } finally { if (held) await new Promise<void>(accept => holder.close(() => accept())); }
  }, 30_000);
});
