import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { image, validateManifest, type DatabaseRecord, type LocalManifest } from "./targets";
import {
  browserRegistrationFile, decideCleanup, developmentDatabaseChecks, disposableStamp, identityCheckRequired, judgeBrowserRegistration, nothingRemoved, notReadyReport,
  refuseLeftoverCleanup, refuseRecord, registrationFiles, stopProcessCommand, type DatabaseFacts, type LeftoverCleanupState,
} from "./test-cleanup";

// Synthetic manifest and database facts; no container or database is used.
const owner = "abcdef123456";
const project = `usp-m1b-${owner}`;
const developmentName = `usp_m1b_${owner}_dev`;
const testName = `usp_m1b_${owner}_test_0123456789ab`;

function manifest(extra: DatabaseRecord[] = []): { m: LocalManifest; development: DatabaseRecord } {
  const development: DatabaseRecord = { name: developmentName, kind: "development", ready: true };
  const m: LocalManifest = {
    version: 1, root: resolve("."), owner, project, container: `${project}-postgres`,
    dockerContext: "desktop-linux", dockerEndpoint: "npipe:////./pipe/dockerDesktopLinuxEngine", containerId: null,
    volume: `${project}-data`, image, port: 55432,
    migrationRole: `usp_m1b_${owner}_migrate`, migrationPassword: "b".repeat(64),
    runtimeRole: `usp_m1b_${owner}_runtime`, runtimePassword: "c".repeat(64),
    databases: [development, ...extra],
  };
  validateManifest(m);
  return { m, development };
}
// What the real development database looks like: marked, migrated, no stamp.
const developmentFacts: DatabaseFacts = { exists: true, stamp: null, marker: { owner, database: developmentName }, tables: 24, connections: 0 };
// A finished test database.
const testFacts = (name = testName): DatabaseFacts => ({ exists: true, stamp: disposableStamp, marker: { owner, database: name }, tables: 24, connections: 0 });

describe("development database protection", () => {
  it.each(Object.keys(developmentDatabaseChecks))("check %s refuses the development database on its own", (name) => {
    const { m, development } = manifest();
    const check = developmentDatabaseChecks[name as keyof typeof developmentDatabaseChecks];
    expect(check(m, development, developmentFacts)).toEqual(expect.any(String));
  });

  it("the record checks still refuse the development record if its database were empty and unmarked", () => {
    // Only the record checks can see it is the development database then; the
    // database checks rely on the marker and stamp the development database always has.
    const { m, development } = manifest();
    const bare: DatabaseFacts = { exists: true, stamp: null, marker: null, tables: 0, connections: 0 };
    for (const name of ["recordKind", "testNameRule", "notDevelopmentName"] as const) {
      expect(developmentDatabaseChecks[name](m, development, bare)).toEqual(expect.any(String));
    }
  });

  it("each check refuses a test record that carries the development database's name", () => {
    // validateManifest would already reject this record; the checks do not rely on it.
    const { m } = manifest();
    const disguised: DatabaseRecord = { name: developmentName, kind: "test", ready: true };
    m.databases.push(disguised);
    expect(developmentDatabaseChecks.testNameRule(m, disguised, developmentFacts)).toEqual(expect.any(String));
    expect(developmentDatabaseChecks.notDevelopmentName(m, disguised, developmentFacts)).toEqual(expect.any(String));
    expect(developmentDatabaseChecks.ownershipMarker(m, disguised, developmentFacts)).toEqual(expect.any(String));
    expect(developmentDatabaseChecks.disposableStamp(m, disguised, developmentFacts)).toEqual(expect.any(String));
  });

  it("the decision refuses the development record before reading any database facts", () => {
    const { m, development } = manifest();
    expect(refuseRecord(m, development)).toEqual(expect.any(String));
    expect(decideCleanup(m, development, developmentFacts).action).toBe("refuse");
    // Even with facts that would pass the database checks.
    expect(decideCleanup(m, development, testFacts(developmentName)).action).toBe("refuse");
    expect(decideCleanup(m, development, { ...developmentFacts, exists: false }).action).toBe("refuse");
  });

  it("every check accepts an ordinary finished test database", () => {
    const record: DatabaseRecord = { name: testName, kind: "test", ready: true };
    const { m } = manifest([record]);
    for (const check of Object.values(developmentDatabaseChecks)) expect(check(m, record, testFacts())).toBeNull();
    expect(decideCleanup(m, record, testFacts())).toEqual({ action: "drop" });
  });
});

describe("leftover test database decisions", () => {
  const leftover = (ready = false): { m: LocalManifest; record: DatabaseRecord } => {
    const record: DatabaseRecord = { name: testName, kind: "test", ready };
    return { m: manifest([record]).m, record };
  };

  it("forgets a record whose database was never created", () => {
    const { m, record } = leftover();
    expect(decideCleanup(m, record, { exists: false, stamp: null, marker: null, tables: 0, connections: 0 }).action).toBe("forget");
  });

  it("a ready record whose database is already gone: no identity check, and only its record goes", () => {
    const { m, record } = leftover(true);
    const gone: DatabaseFacts = { exists: false, stamp: null, marker: null, tables: 0, connections: 0 };
    expect(identityCheckRequired(record, gone)).toBe(false);
    expect(decideCleanup(m, record, gone)).toEqual({ action: "forget", reason: expect.any(String) });
    // Still refused for the development record, gone or not.
    const development = m.databases.find(d => d.kind === "development")!;
    expect(decideCleanup(m, development, gone).action).toBe("refuse");
  });

  it("a ready database is never dropped without the identity check", () => {
    const { m, record } = leftover(true);
    const development = m.databases.find(d => d.kind === "development")!;
    const factsList: DatabaseFacts[] = [
      testFacts(), developmentFacts, { ...testFacts(), exists: false }, { ...developmentFacts, exists: false },
      { exists: true, stamp: disposableStamp, marker: null, tables: 0, connections: 0 },
      { exists: true, stamp: null, marker: null, tables: 0, connections: 0 },
      { exists: false, stamp: null, marker: null, tables: 0, connections: 0 },
    ];
    let drops = 0;
    for (const candidate of [record, development]) for (const facts of factsList) {
      if (decideCleanup(m, candidate, facts).action !== "drop") continue;
      drops++;
      expect(identityCheckRequired(candidate, facts)).toBe(true);
    }
    expect(drops).toBeGreaterThan(0); // the loop did reach the drop decision
    expect(identityCheckRequired({ ...record, ready: false }, testFacts())).toBe(false); // unfinished records never had one
  });

  it.each([["LF", "\n"], ["CRLF", "\r\n"]])("local.mts has one DROP DATABASE, inside removeTestDatabase() (%s line endings)", (_ending, newline) => {
    const source = readFileSync("tools/database/local.mts", "utf8").replace(/\r?\n/g, newline);
    expect(source.match(/DROP DATABASE/g)).toHaveLength(1);
    const body = /async function removeTestDatabase[\s\S]*?\r?\n}\r?\n/.exec(source)?.[0] ?? "";
    expect(body).toContain("DROP DATABASE");
  });

  it("local.mts → removeTestDatabase() skips the identity check and decides from one and the same read of the facts", () => {
    const source = readFileSync("tools/database/local.mts", "utf8");
    const body = /async function removeTestDatabase[\s\S]*?\r?\n}\r?\n/.exec(source)?.[0] ?? "";
    expect(body.match(/readDatabaseFacts\(/g)).toHaveLength(1);
    expect(body.match(/assertDatabaseIdentity\(/g)).toHaveLength(1);
    expect(body).toMatch(/const facts = readDatabaseFacts\(m, record\.name\);[\s\S]*if \(identityCheckRequired\(record, facts\)\) await assertDatabaseIdentity\([\s\S]*decideCleanup\(m, record, facts\)/);
  });

  it("drops an empty database killed before its marker, with or without the stamp", () => {
    const { m, record } = leftover();
    expect(decideCleanup(m, record, { exists: true, stamp: disposableStamp, marker: null, tables: 0, connections: 0 }).action).toBe("drop");
    expect(decideCleanup(m, record, { exists: true, stamp: null, marker: null, tables: 0, connections: 0 }).action).toBe("drop");
  });

  it("accepts manual QA's own creation marker as the stamp", () => {
    const { m, record } = leftover(true);
    expect(decideCleanup(m, record, { ...testFacts(), stamp: `mqa_${"a".repeat(32)}` }).action).toBe("drop");
  });

  it.each<[string, Partial<DatabaseFacts>]>([
    ["tables but no marker", { marker: null }],
    ["a marker naming the development database", { marker: { owner, database: developmentName } }],
    ["a marker naming another test database", { marker: { owner, database: `usp_m1b_${owner}_test_ffffffffffff` } }],
    ["a marker from another owner", { marker: { owner: "fedcba654321", database: testName } }],
    ["no stamp on a marked database", { stamp: null }],
    ["an unknown database comment", { stamp: "something else" }],
    ["open connections", { connections: 1 }],
  ])("refuses a database with %s", (_label, change) => {
    const { m, record } = leftover(true);
    expect(decideCleanup(m, record, { ...testFacts(), ...change }).action).toBe("refuse");
  });

  it.each([
    ["a name outside the rule", `usp_m1b_${owner}_test_XYZ`],
    ["another owner's prefix", "usp_m1b_fedcba654321_test_0123456789ab"],
    ["a non-test name", `usp_m1b_${owner}_other`],
  ])("refuses %s", (_label, name) => {
    const { m } = manifest();
    const record: DatabaseRecord = { name, kind: "test", ready: true };
    m.databases.push(record); // bypasses validateManifest on purpose
    expect(decideCleanup(m, record, testFacts(name)).action).toBe("refuse");
  });

  it("refuses a record that is not in the manifest", () => {
    const { m } = manifest();
    const record: DatabaseRecord = { name: testName, kind: "test", ready: true };
    expect(decideCleanup(m, record, testFacts()).action).toBe("refuse");
  });
});

describe("when the leftover cleanup refuses before looking at any database", () => {
  const lock = { pid: 4242, startedAt: "2026-12-08T10:00:00.000Z", command: "test" };
  const clear: LeftoverCleanupState = { runLock: { state: "free" }, registrations: [], windowsFeedQaManifest: false };

  it("goes ahead with no lock, its own lock, a stale lock, or only a browser test registration (judged separately)", () => {
    expect(refuseLeftoverCleanup(clear)).toBeNull();
    expect(refuseLeftoverCleanup({ ...clear, runLock: { state: "own" } })).toBeNull();
    expect(refuseLeftoverCleanup({ ...clear, runLock: { state: "stale", lock, hint: "" } })).toBeNull();
    expect(refuseLeftoverCleanup({ ...clear, registrations: [browserRegistrationFile] })).toBeNull();
  });

  it.each(registrationFiles.filter(path => path !== browserRegistrationFile))("refuses while %s exists", (path) => {
    expect(refuseLeftoverCleanup({ ...clear, registrations: [path] })).toContain(path);
    expect(refuseLeftoverCleanup({ ...clear, runLock: { state: "own" }, registrations: [browserRegistrationFile, path] })).toContain(path);
  });

  it("refuses while another run holds a live lock, naming it with the lock's path and how to check it", () => {
    const reason = refuseLeftoverCleanup({ ...clear, runLock: { state: "live", lock, hint: "Lock file: /repo/.cache/m1b/run.lock" } });
    expect(reason).toContain("process 4242, test");
    expect(reason).toContain("Lock file: /repo/.cache/m1b/run.lock");
  });

  it("refuses the Windows Feed QA manifest, whatever else is true", () => {
    expect(refuseLeftoverCleanup({ ...clear, windowsFeedQaManifest: true })).toMatch(/Windows Feed QA/);
    expect(refuseLeftoverCleanup({ runLock: { state: "own" }, registrations: [], windowsFeedQaManifest: true })).toMatch(/Windows Feed QA/);
  });
});

describe("what a refusal says about the run lock", () => {
  it("says only that nothing was removed when no stale lock was replaced", () => {
    expect(nothingRemoved(false)).toBe("Nothing was removed.");
  });

  it("says that a stale run lock was replaced when the remove command replaced one before refusing", () => {
    expect(nothingRemoved(true)).toBe("Nothing was removed. A stale run lock was replaced.");
  });

  it("every refusal in local.mts → cleanTests() uses it, with the flag only for the remove command", () => {
    const source = readFileSync("tools/database/local.mts", "utf8");
    expect(source).not.toMatch(/Nothing was removed/); // no hand-written copy that could miss the lock
    const cleanTests = /async function cleanTests[\s\S]*?\r?\n}\r?\n/.exec(source)?.[0] ?? "";
    expect(cleanTests).toContain("nothingRemoved(remove && staleRunLockReplaced)");
    // Lock/registration, stopped container (stopped-container fix), live browser server, browser registration.
    expect(cleanTests.match(/\$\{nothing\}/g)).toHaveLength(4);
    // The flag is set only by acquireRunLock()'s log, which it calls only when it replaces a stale lock.
    expect(source).toMatch(/acquireRunLock\(runLockPath, command, \{ log: message => \{ staleRunLockReplaced = true;/);
  });
});

describe("leftover browser test server registration", () => {
  const record: DatabaseRecord = { name: testName, kind: "test", ready: true };
  const serverCommand = "node  tools/identity/local-server.mts";
  const judge = (control: unknown, alive: boolean, command: string | null = serverCommand) =>
    judgeBrowserRegistration(manifest([record]).m, control, { exists: () => alive, commandLine: () => command });

  it("is stale when its server process no longer exists", () => {
    expect(judge({ databaseName: testName, pid: 39352 }, false)).toEqual({ state: "stale" });
  });

  it("reports a live leftover server with its PID and command", () => {
    expect(judge({ databaseName: testName, pid: 39352 }, true)).toEqual({ state: "live", pid: 39352, command: serverCommand });
    expect(judge({ databaseName: testName, pid: 39352 }, true, String.raw`"C:\node.exe" C:\repo\tools\identity\local-server.mts`).state).toBe("live");
  });

  it("treats a PID now used by another program as stale and never offers to stop it", () => {
    expect(judge({ databaseName: testName, pid: 39352 }, true, String.raw`C:\Windows\explorer.exe`)).toEqual({ state: "stale" });
    expect(judge({ databaseName: testName, pid: 39352 }, true, "node tools/identity/local-server.mts.bak")).toEqual({ state: "stale" });
  });

  it("refuses when the command cannot be read, the file is malformed, or it names a non-test database", () => {
    expect(judge({ databaseName: testName, pid: 39352 }, true, null).state).toBe("refuse");
    expect(judge({ databaseName: testName }, false).state).toBe("refuse");
    expect(judge(null, false).state).toBe("refuse");
    expect(judge({ databaseName: developmentName, pid: 39352 }, false).state).toBe("refuse");
    expect(judge({ databaseName: `usp_m1b_${owner}_test_ffffffffffff`, pid: 39352 }, false).state).toBe("refuse");
  });

  it("gives the exact stop command for the platform", () => {
    expect(stopProcessCommand(39352, "win32")).toBe("taskkill /PID 39352 /T /F");
    expect(stopProcessCommand(39352, "linux")).toBe("kill 39352");
  });
});

describe("notReadyReport: db:status and db:resume name every incomplete record at once", () => {
  const first = { name: `usp_m1b_${owner}_test_2e5e316162f6`, kind: "test", ready: false } as const;
  const second = { name: `usp_m1b_${owner}_test_7b3dd3059d5e`, kind: "test", ready: false } as const;

  it("is null when every record is ready", () => {
    expect(notReadyReport(manifest([{ name: testName, kind: "test", ready: true }]).m)).toBeNull();
  });

  it("lists every not-ready test record, not only the first, and points to the leftover cleanup", () => {
    const report = notReadyReport(manifest([first, { name: testName, kind: "test", ready: true }, second]).m) ?? "";
    expect(report).toContain(`2 test database records are listed in the local manifest but not ready: ${first.name}, ${second.name}.`);
    expect(report).not.toContain(testName);
    expect(report).toContain("npm run db:clean-tests to see the reason for each");
    expect(report).toContain("npm run db:clean-tests:remove");
    expect(notReadyReport(manifest([second]).m)).toContain(`1 test database record is listed in the local manifest but not ready: ${second.name}.`);
  });

  it("an incomplete development record is named on its own and never sent to the test cleanup", () => {
    const { m } = manifest([first]);
    m.databases[0] = { ...m.databases[0], ready: false };
    const report = notReadyReport(m) ?? "";
    const [testLines, developmentLine] = [report.split("\n").slice(0, 2).join("\n"), report.split("\n")[2]];
    expect(testLines).toContain(first.name);
    expect(testLines).not.toContain(developmentName);
    expect(developmentLine).toBe(`Incomplete development database setup requires inspection: ${developmentName} is listed in the local manifest but not ready; db:clean-tests never touches it, so it needs a person to look.`);
    expect(notReadyReport({ databases: [{ name: developmentName, kind: "development", ready: false }] })).not.toContain("db:clean-tests:remove");
  });
});
