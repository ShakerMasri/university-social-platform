import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ContainerState } from "./owned-resources";
import { image, validateManifest, type DatabaseRecord, type LocalManifest } from "./targets";
import { registerTestRecords } from "./test-records";

// Synthetic manifest and container states; no Docker call is made and the real
// container is never stopped, started or inspected.
const owner = "abcdef123456";
const project = `usp-m1b-${owner}`;
const healthy: ContainerState = { Status: "running", Running: true, Health: { Status: "healthy" } };
const stopped: ContainerState = { Status: "exited", Running: false, Health: { Status: "unhealthy" } };

function manifest(extra: DatabaseRecord[] = []): LocalManifest {
  return validateManifest({
    version: 1, root: resolve("."), owner, project, container: `${project}-postgres`,
    dockerContext: "desktop-linux", dockerEndpoint: "npipe:////./pipe/dockerDesktopLinuxEngine", containerId: null,
    volume: `${project}-data`, image, port: 55432,
    migrationRole: `usp_m1b_${owner}_migrate`, migrationPassword: "b".repeat(64),
    runtimeRole: `usp_m1b_${owner}_runtime`, runtimePassword: "c".repeat(64),
    databases: [{ name: `usp_m1b_${owner}_dev`, kind: "development", ready: true }, ...extra],
  });
}
const testRecord = (hex: string, ready = false): DatabaseRecord => ({ name: `usp_m1b_${owner}_test_${hex}`, kind: "test", ready });

function writer(state: ContainerState) {
  const saved: string[] = [];
  return { saved, containerState: () => state, save: (m: LocalManifest) => { saved.push(JSON.stringify(m.databases)); } };
}

describe("registerTestRecords: the only way a run adds test-database records", () => {
  it.each([
    ["stopped", stopped, /is not running \(status: exited\); start it with npm run db:resume/],
    ["still starting", { ...healthy, Health: { Status: "starting" } }, /is still starting/],
    ["paused", { Status: "paused", Running: true, Health: { Status: "healthy" } }, /is not running normally \(status: paused\)/],
  ] as [string, ContainerState, RegExp][])("a %s container is refused before anything is written", (_label, state, reason) => {
    const m = manifest();
    const before = JSON.stringify(m.databases);
    const io = writer(state);
    expect(() => registerTestRecords(m, [testRecord("0123456789ab")], io))
      .toThrow(new RegExp(`^Refused: the project database container ${project}-postgres ${reason.source}.*Nothing was written\\.$`));
    expect(JSON.stringify(m.databases)).toBe(before);
    expect(io.saved).toEqual([]);
  });

  it("a running, healthy container gets every record in one save", () => {
    const m = manifest();
    const records = [testRecord("0123456789ab"), testRecord("ba9876543210")];
    const io = writer(healthy);
    registerTestRecords(m, records, io);
    expect(m.databases.slice(1)).toEqual(records);
    expect(io.saved).toHaveLength(1);
    expect(JSON.parse(io.saved[0])).toHaveLength(3);
  });

  it("a name already in the manifest is never adopted, and nothing is written", () => {
    const leftover = testRecord("0123456789ab");
    const m = manifest([leftover]);
    const before = JSON.stringify(m.databases);
    const io = writer(healthy);
    expect(() => registerTestRecords(m, [testRecord("ba9876543210"), { ...leftover }], io)).toThrow(/that name is already in the manifest\. Nothing was written\.$/);
    expect(() => registerTestRecords(m, [testRecord("ba9876543210"), testRecord("ba9876543210")], io)).toThrow(/already in the manifest/);
    expect(JSON.stringify(m.databases)).toBe(before);
    expect(io.saved).toEqual([]);
  });

  it("only test records go through here (the development record is created by db:setup only)", () => {
    const m = manifest();
    const io = writer(healthy);
    expect(() => registerTestRecords(m, [{ name: `usp_m1b_${owner}_test_0123456789ab`, kind: "development", ready: true }], io)).toThrow(/only test records/);
    expect(io.saved).toEqual([]);
  });

  it("a ready test record whose name just left the manifest may be put back (db:guard-check case 3b)", () => {
    const m = manifest();
    const io = writer(healthy);
    registerTestRecords(m, [testRecord("0123456789ab", true)], io);
    expect(m.databases[1]).toEqual(testRecord("0123456789ab", true));
  });
});

// Source checks: no other code in tools/ may add a record or write the manifest,
// so a new command cannot skip the container check. CRLF copies are checked too.
function toolSources(): { path: string; source: string }[] {
  const files: { path: string; source: string }[] = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.m?ts$/.test(entry.name) && !/\.test\.m?ts$/.test(entry.name)) files.push({ path: path.replace(/\\/g, "/"), source: readFileSync(path, "utf8") });
    }
  };
  walk("tools");
  return files;
}

describe("every test-record write goes through registerTestRecords()", () => {
  it.each([["LF", "\n"], ["CRLF", "\r\n"]])("no file in tools/ adds to a manifest's databases except test-records.ts (%s line endings)", (_ending, newline) => {
    const adds: string[] = [];
    const assignments: string[] = [];
    for (const { path, source } of toolSources()) {
      const text = source.replace(/\r?\n/g, newline);
      for (const match of text.matchAll(/\.databases\s*\.\s*(?:push|unshift|splice|fill|copyWithin)\s*\(/g)) adds.push(`${path}: ${match[0]}`);
      // Reassigning the list may only shrink it (removeTestDatabase()).
      for (const match of text.matchAll(/\.databases\s*=(?!=)[^;]*/g)) {
        if (!/^\.databases\s*=\s*m\.databases\.filter\(/.test(match[0])) assignments.push(`${path}: ${match[0]}`);
      }
    }
    expect(adds).toEqual(["tools/database/test-records.ts: .databases.push("]);
    expect(assignments).toEqual([]);
  });

  it("the manifest file is written only by local.mts → save() and db:setup's first write", () => {
    const writes = toolSources().flatMap(({ path, source }) => [...source.matchAll(/writeFileSync\(\s*manifestPath\b/g)].map(() => path));
    expect(writes).toEqual(["tools/database/local.mts", "tools/database/local.mts"]);
    const local = readFileSync("tools/database/local.mts", "utf8");
    expect(/function save\(m: LocalManifest\) \{\s*validateManifest\(m\);\s*writeFileSync\(manifestPath,/.test(local)).toBe(true);
    expect(/async function setup\([\s\S]*?writeFileSync\(manifestPath, JSON\.stringify\(m, null, 2\), \{ flag: "wx"/.test(local)).toBe(true);
  });

  it("local.mts → registerRunRecords() reads the container's state fresh for each registration", () => {
    const local = readFileSync("tools/database/local.mts", "utf8");
    expect(local).toMatch(/function registerRunRecords\(m: LocalManifest, records: DatabaseRecord\[\]\) \{\s*registerTestRecords\(m, records, \{ containerState: \(\) => containerState\(m\), save \}\);\s*\}/);
    // The optional timeout is used only by the health wait (resumePreviewDatabase()); registration reads without one.
    expect(local).toMatch(/function containerState\(m: LocalManifest, timeout\?: number\): ContainerState \{\s*return JSON\.parse\(execute\("docker", \["inspect", "--type", "container", "--format", "\{\{json \.State\}\}", m\.container\], undefined, process\.env, timeout\)\)/);
    expect(local).toMatch(/function execute\(command: string, args: string\[\], input\?: string, env = process\.env, timeout\?: number\) \{\s*const result = spawnSync\(command, args, \{ input, env, encoding: "utf8", windowsHide: true, timeout \}\);/);
  });

  // Third review P3-2: each read in the health wait is limited, so one hung
  // `docker inspect` cannot outlast the 30 s wait of db:resume, dev and preview.
  it("local.mts → resumePreviewDatabase() waits with a 5 s limit on each state read", () => {
    const local = readFileSync("tools/database/local.mts", "utf8");
    expect(local).toMatch(/^const containerReadTimeoutMs = 5_000;\r?$/m);
    const resume = /async function resumePreviewDatabase[\s\S]*?\r?\n}\r?\n/.exec(local)?.[0] ?? "";
    expect(resume).toMatch(/await waitUntilContainerReady\(m\.container, \(\) => containerState\(m, containerReadTimeoutMs\), containerReadyWait\);/);
    expect(resume.match(/waitUntilContainerReady\(/g)).toHaveLength(1);
  });

  it("local.mts → db:status checks the container, then reports every incomplete record before the identity loop; db:resume reports them after starting it", () => {
    const local = readFileSync("tools/database/local.mts", "utf8");
    const branch = (command: string) => new RegExp(`command === "${command}"\\) \\{([\\s\\S]*?)console\\.log`).exec(local)?.[1] ?? "";
    const report = /const incomplete = notReadyReport\(m\);\s*if \(incomplete\) throw new Error\(incomplete\);\s*for \(const record of m\.databases\) await assertDatabaseIdentity/;
    expect(branch("status")).toMatch(/verifyResources\(m\);\s*requireRunningContainer\(m\);/);
    expect(branch("status")).toMatch(report);
    expect(branch("resume")).toMatch(/await resumePreviewDatabase\(m\);\s*const incomplete/);
    expect(branch("resume")).toMatch(report);
  });
});
