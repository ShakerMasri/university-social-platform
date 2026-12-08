import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { acquireRunLock } from "./run-lock";
import { operationalFiles, registrationRefusal, removeLocalSetup, type SetupRemovalSteps } from "./setup-removal";
import { registrationFiles } from "./test-cleanup";
import { image, windowsFeedQaDocker, type DatabaseRecord, type LocalManifest } from "./targets";

// Synthetic steps: nothing here touches Docker or a database. Each step records
// that it ran, so a refusal can be shown to happen before the destructive step.
const owner = "abcdef123456";
const development: DatabaseRecord = { name: `usp_m1b_${owner}_dev`, kind: "development", ready: true };
const directory = "/repo/.cache/m1b";
let calls: string[];

function steps(change: Partial<SetupRemovalSteps> = {}): SetupRemovalSteps {
  return {
    takeRunLock: () => { calls.push("lock"); return () => calls.push("release"); },
    registrationsPresent: () => { calls.push("registrations"); return []; },
    localDirectory: { path: directory, expected: directory, files: () => { calls.push("files"); return [...operationalFiles]; } },
    verifyOwnedResources: () => { calls.push("verify"); },
    records: [development],
    checkIdentity: async () => { calls.push("identity"); },
    destroy: () => { calls.push("destroy"); },
    ...change,
  };
}
beforeEach(() => { calls = []; });

describe("db:cleanup removes the setup only after every check passed", () => {
  it("runs every check, then destroys once, then releases the lock", async () => {
    await removeLocalSetup(steps());
    expect(calls).toEqual(["lock", "registrations", "verify", "identity", "files", "destroy", "release"]);
  });

  it("also accepts its own run lock file in the directory (removed with the operational files)", async () => {
    await removeLocalSetup(steps({ localDirectory: { path: directory, expected: directory, files: () => [...operationalFiles, "run.lock"] } }));
    expect(calls).toContain("destroy");
  });

  it.each(registrationFiles)("refuses while %s exists", async (path) => {
    await expect(removeLocalSetup(steps({ registrationsPresent: () => [path] }))).rejects.toThrow(path);
    expect(calls).not.toContain("destroy");
    expect(calls.at(-1)).toBe("release");
  });

  it("the registration refusal names, for each file, the command that stops it or clears it when its session is gone", () => {
    const waysOut: Record<(typeof registrationFiles)[number], RegExp> = {
      ".cache/m2-preview.json": /npm run preview:stop, which also clears this file when the server is already gone/,
      ".cache/m2-preview-check.json": /npm run qa:manual:stop; a file left by a killed preview check needs a person to look/,
      ".cache/m2-browser.json": /npm run db:clean-tests checks it and npm run db:clean-tests:remove clears it/,
      ".cache/manual-qa.json": /npm run qa:manual:stop, which also cleans up after a session that is no longer running/,
    };
    for (const path of registrationFiles) expect(registrationRefusal([path])).toMatch(waysOut[path]);
    const all = registrationRefusal(registrationFiles);
    for (const path of registrationFiles) expect(all).toContain(`${path}: `);
    expect(registrationRefusal([".cache/unknown.json"])).toContain(".cache/unknown.json: inspect it");
  });

  it("refuses when the local directory is not the project's .cache/m1b", async () => {
    await expect(removeLocalSetup(steps({ localDirectory: { path: "/elsewhere", expected: directory, files: () => [] } }))).rejects.toThrow(/path mismatch/);
    expect(calls).not.toContain("destroy");
  });

  it("refuses when the container, volume or Docker context is not this setup's own", async () => {
    await expect(removeLocalSetup(steps({ verifyOwnedResources: () => { throw new Error("Container ownership or target mismatch"); } })))
      .rejects.toThrow(/Container ownership/);
    expect(calls).not.toContain("destroy");
  });

  it("refuses a database record that is not ready", async () => {
    const leftover: DatabaseRecord = { name: `usp_m1b_${owner}_test_0123456789ab`, kind: "test", ready: false };
    await expect(removeLocalSetup(steps({ records: [development, leftover] }))).rejects.toThrow(/Incomplete database setup/);
    expect(calls).not.toContain("destroy");
  });

  it("refuses when a database's ownership marker does not match", async () => {
    await expect(removeLocalSetup(steps({ checkIdentity: async () => { throw new Error("Project-local database identity check failed"); } })))
      .rejects.toThrow(/identity check failed/);
    expect(calls).not.toContain("destroy");
  });

  it("refuses an unknown file in the local directory, including a renamed stale lock", async () => {
    for (const extra of ["notes.txt", "run.lock.stale-123-abcd"]) {
      calls = [];
      await expect(removeLocalSetup(steps({ localDirectory: { path: directory, expected: directory, files: () => [...operationalFiles, extra] } })))
        .rejects.toThrow(extra);
      expect(calls).not.toContain("destroy");
    }
  });

  it("releases the lock even when the destructive step fails", async () => {
    await expect(removeLocalSetup(steps({ destroy: () => { throw new Error("Docker operation failed"); } }))).rejects.toThrow(/Docker/);
    expect(calls.at(-1)).toBe("release");
  });
});

describe("db:cleanup and the run lock (real lock file)", () => {
  let folder: string, lockPath: string;
  beforeEach(() => { folder = mkdtempSync(join(tmpdir(), "usp-setup-removal-")); lockPath = join(folder, "run.lock"); });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const runLock = JSON.stringify({ pid: 4242, startedAt: "2026-12-08T10:00:00.000Z", command: "test" });
  const lookup = (alive: boolean) => ({ exists: () => alive, commandLine: () => "node tools/database/local.mts test" });

  it("refuses while another run holds the lock, before any other check, and leaves that lock alone", async () => {
    writeFileSync(lockPath, runLock);
    const removal = removeLocalSetup(steps({ takeRunLock: () => acquireRunLock(lockPath, "cleanup", { pid: 5151, ...lookup(true) }) }));
    await expect(removal).rejects.toThrow(/Another test-database run is active \(process 4242, test/);
    expect(calls).toEqual([]); // not even the read-only checks ran
    expect(readFileSync(lockPath, "utf8")).toBe(runLock);
  });

  it("refuses a malformed lock instead of guessing", async () => {
    writeFileSync(lockPath, "not json");
    await expect(removeLocalSetup(steps({ takeRunLock: () => acquireRunLock(lockPath, "cleanup", lookup(false)) }))).rejects.toThrow(/malformed/);
    expect(calls).toEqual([]);
  });

  it("replaces a stale lock, holds it while it works, and never leaves it behind", async () => {
    writeFileSync(lockPath, runLock);
    let heldDuringDestroy = "";
    await removeLocalSetup(steps({
      takeRunLock: () => acquireRunLock(lockPath, "cleanup", { pid: 5151, ...lookup(false), log: () => {} }),
      destroy: () => { heldDuringDestroy = readFileSync(lockPath, "utf8"); calls.push("destroy"); },
    }));
    expect(JSON.parse(heldDuringDestroy)).toMatchObject({ pid: 5151, command: "cleanup" });
    expect(existsSync(lockPath)).toBe(false);
  });
});

// The real `npm run db:cleanup` command (node tools/database/local.mts cleanup),
// run in an empty temporary folder with a synthetic manifest for a container
// that does not exist. DOCKER_HOST is set to an unusable address, so even if a
// refusal were missing, no Docker command could reach the real engine.
describe("db:cleanup as a real process (synthetic setup, no Docker reached)", () => {
  let folder: string;
  beforeEach(() => {
    folder = realpathSync(mkdtempSync(join(tmpdir(), "usp-db-cleanup-")));
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "university-social-platform" }));
    writeFileSync(join(folder, "compose.m1b.yaml"), "");
    mkdirSync(join(folder, ".cache", "m1b"), { recursive: true });
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  function manifest(windowsFeedQa: boolean): LocalManifest {
    const owner = "0123456789ab", prefix = `usp_m1b_${owner}`;
    return {
      version: 1, root: folder, owner, project: `usp-m1b-${owner}`, container: `usp-m1b-${owner}-postgres`,
      dockerContext: "desktop-linux", dockerEndpoint: "npipe:////./pipe/dockerDesktopLinuxEngine",
      containerId: "a".repeat(64), volume: `usp-m1b-${owner}-data`,
      image: windowsFeedQa ? windowsFeedQaDocker.image : image, port: windowsFeedQa ? windowsFeedQaDocker.port : 55432,
      ...(windowsFeedQa ? { feedQaWindowsSnapshot: "d".repeat(64) } : {}),
      migrationRole: `${prefix}_migrate`, migrationPassword: "b".repeat(64),
      runtimeRole: `${prefix}_runtime`, runtimePassword: "c".repeat(64),
      databases: [{ name: `${prefix}_dev`, kind: "development", ready: true }],
    };
  }
  function cleanup(m: LocalManifest) {
    const content = JSON.stringify(m, null, 2);
    writeFileSync(join(folder, ".cache", "m1b", "manifest.json"), content);
    const result = spawnSync(process.execPath, [resolve("tools/database/local.mts"), "cleanup"], {
      cwd: folder, encoding: "utf8", windowsHide: true, timeout: 25_000,
      env: { ...process.env, DOCKER_HOST: "tcp://127.0.0.1:1" },
    });
    return { ...result, manifestKept: readFileSync(join(folder, ".cache", "m1b", "manifest.json"), "utf8") === content };
  }

  it("refuses a Windows Feed QA manifest before anything else (local.mts → readOrdinaryManifest())", () => {
    const run = cleanup(manifest(true));
    expect(run.stderr).toContain("Use the dedicated Windows Feed QA commands for this campaign");
    expect(run.status).toBe(1);
    expect(run.manifestKept).toBe(true);
    expect(readdirSync(join(folder, ".cache", "m1b"))).toEqual(["manifest.json"]); // the run lock was never taken
  }, 30_000);

  it("refuses an ambient DOCKER_HOST before any Docker command, and releases its lock", () => {
    const run = cleanup(manifest(false));
    expect(run.stderr).toContain("Ambient DOCKER_HOST is not allowed for this local setup");
    expect(run.status).toBe(1);
    expect(run.manifestKept).toBe(true);
    expect(readdirSync(join(folder, ".cache", "m1b"))).toEqual(["manifest.json"]);
  }, 30_000);
});
