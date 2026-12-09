// Decides whether a disposable test database (or its manifest record) may be
// removed. Pure: the caller reads the facts from the verified owned container
// and performs the single DROP. Nothing here may ever accept the development
// database, and each of the five checks below refuses it on its own.
import { describeRunLock, type RunLock } from "./run-lock.ts";
import type { DatabaseRecord, LocalManifest } from "./targets.ts";

/** Comment set on every test database in the same psql call as CREATE DATABASE. */
export const disposableStamp = "usp_disposable_test";
// Manual QA replaces the comment with its own creation marker; it is set only on
// test databases (tools/testing/manual-session.mts).
const manualQaStamp = /^mqa_[a-f0-9]{32}$/;

export type DatabaseFacts = {
  exists: boolean;
  /** COMMENT ON DATABASE, or null. */
  stamp: string | null;
  /** The `__m1b.guard` row, or null when the table or its row is missing. */
  marker: { owner: string; database: string } | null;
  /** Ordinary and partitioned tables outside the system schemas. */
  tables: number;
  /** Other client connections to this database. */
  connections: number;
};

export function testDatabaseNameRule(m: Pick<LocalManifest, "owner">) {
  return new RegExp(`^usp_m1b_${m.owner}_test_[a-f0-9]{12}$`);
}

type Check = (m: LocalManifest, record: DatabaseRecord, facts: DatabaseFacts) => string | null;

/** Each check returns a refusal reason, or null if it accepts. */
export const developmentDatabaseChecks: Readonly<Record<
  "recordKind" | "testNameRule" | "notDevelopmentName" | "ownershipMarker" | "disposableStamp", Check
>> = {
  recordKind(m, record) {
    return record.kind === "test" && m.databases.includes(record) ? null : "the manifest record is not a test database record";
  },
  testNameRule(m, record) {
    return testDatabaseNameRule(m).test(record.name) ? null : "the name does not follow the test-database naming rule";
  },
  notDevelopmentName(m, record) {
    const development = new Set([`usp_m1b_${m.owner}_dev`, ...m.databases.filter(d => d.kind === "development").map(d => d.name)]);
    return development.has(record.name) ? "the name is the development database's name" : null;
  },
  ownershipMarker(m, record, facts) {
    if (!facts.marker) return facts.tables === 0 ? null : "the database has tables but no ownership marker";
    return facts.marker.owner === m.owner && facts.marker.database === record.name && testDatabaseNameRule(m).test(facts.marker.database)
      ? null : "the ownership marker does not name this owner's test database";
  },
  disposableStamp(_m, _record, facts) {
    if (facts.stamp === null) return !facts.marker && facts.tables === 0 ? null : "the database has no disposable-test stamp";
    return facts.stamp === disposableStamp || manualQaStamp.test(facts.stamp) ? null : "the database comment is not a disposable-test stamp";
  },
};

export type CleanupDecision =
  | { action: "drop" }
  | { action: "forget"; reason: string }
  | { action: "refuse"; reason: string };

const recordChecks = ["recordKind", "testNameRule", "notDevelopmentName"] as const;
const databaseChecks = ["ownershipMarker", "disposableStamp"] as const;

/**
 * Record-only checks, run before anything connects to the database. The
 * development record is refused here, before any SQL.
 */
export function refuseRecord(m: LocalManifest, record: DatabaseRecord): string | null {
  const noFacts: DatabaseFacts = { exists: false, stamp: null, marker: null, tables: 0, connections: 0 };
  for (const name of recordChecks) {
    const reason = developmentDatabaseChecks[name](m, record, noFacts);
    if (reason) return reason;
  }
  return null;
}

export function decideCleanup(m: LocalManifest, record: DatabaseRecord, facts: DatabaseFacts): CleanupDecision {
  const recordRefusal = refuseRecord(m, record);
  if (recordRefusal) return { action: "refuse", reason: recordRefusal };
  // Listed but never created (interrupted before CREATE DATABASE): only the record goes.
  if (!facts.exists) return { action: "forget", reason: "listed in the manifest, but no such database exists" };
  for (const name of databaseChecks) {
    const reason = developmentDatabaseChecks[name](m, record, facts);
    if (reason) return { action: "refuse", reason };
  }
  if (facts.connections !== 0) return { action: "refuse", reason: "the database has open connections" };
  return { action: "drop" };
}

/**
 * Whether removing this record needs the database identity check first: a ready
 * record whose database exists. A ready record whose database is already gone
 * (a kill during the final DROP) cannot connect for it; decideCleanup() on the
 * same facts then allows only "forget" (the manifest record goes) or "refuse".
 */
export function identityCheckRequired(record: DatabaseRecord, facts: DatabaseFacts) {
  return record.ready && facts.exists;
}

/**
 * For db:status and db:resume, before any identity check: every record that is
 * listed but not ready, in one message (targets.ts → assertDatabaseIdentity()
 * stops at the first; the app uses it too, so it stays as it is). Test records
 * point to the leftover cleanup; an incomplete development record never does,
 * because that cleanup never touches it. Null when every record is ready.
 */
export function notReadyReport(m: Pick<LocalManifest, "databases">): string | null {
  const tests = m.databases.filter(d => !d.ready && d.kind === "test").map(d => d.name);
  const others = m.databases.filter(d => !d.ready && d.kind !== "test").map(d => d.name);
  const lines: string[] = [];
  if (tests.length) {
    lines.push(`Incomplete database setup requires inspection: ${tests.length === 1 ? "1 test database record is" : `${tests.length} test database records are`} listed in the local manifest but not ready: ${tests.join(", ")}.`,
      "Run npm run db:clean-tests to see the reason for each (it changes nothing), then npm run db:clean-tests:remove to remove them.");
  }
  if (others.length) {
    lines.push(`Incomplete development database setup requires inspection: ${others.join(", ")} is listed in the local manifest but not ready; db:clean-tests never touches it, so it needs a person to look.`);
  }
  return lines.length ? lines.join("\n") : null;
}

/**
 * Files that mean a test server, preview or manual QA session may still use a
 * test database. The browser test registration is listed too, but the leftover
 * cleanup judges it on its own (judgeBrowserRegistration) after this check.
 */
export const registrationFiles = [".cache/m2-browser.json", ".cache/m2-preview.json", ".cache/m2-preview-check.json", ".cache/manual-qa.json"] as const;
export const browserRegistrationFile = ".cache/m2-browser.json";

export type LeftoverCleanupState = {
  /** "own": this process holds the lock (the remove command takes it first). */
  runLock: { state: "free" | "own" } | { state: "stale" | "live"; lock: RunLock; hint: string };
  /** Registration files present, other than the browser test registration. */
  registrations: readonly string[];
  /** The manifest belongs to a Windows Feed QA campaign. */
  windowsFeedQaManifest: boolean;
};

/**
 * Whether the leftover cleanup must refuse before it looks at any database or
 * removes any file. A stale lock is not a reason: it is reported and replaced.
 */
export function refuseLeftoverCleanup(state: LeftoverCleanupState): string | null {
  if (state.windowsFeedQaManifest) return "this setup belongs to a Windows Feed QA campaign; use its own commands";
  if (state.runLock.state === "live") {
    return `a test-database run is active (${describeRunLock(state.runLock.lock)}); its databases are in use. Run this again when it has finished. ${state.runLock.hint}`;
  }
  const registrations = state.registrations.filter(path => path !== browserRegistrationFile);
  if (registrations.length) return `a test server, preview or manual QA session may still use a test database (${registrations.join(", ")}). Stop it first`;
  return null;
}

/**
 * The closing words of every refusal of db:clean-tests and db:clean-tests:remove.
 * The remove command takes the run lock first and replaces a stale one, so a
 * refusal after that must not claim that nothing at all changed.
 */
export function nothingRemoved(staleLockReplaced: boolean) {
  return staleLockReplaced ? "Nothing was removed. A stale run lock was replaced." : "Nothing was removed.";
}

// A browser run's test server registration (`.cache/m2-browser.json`, written by
// tools/identity/local-server.mts). Read only when no live run holds the lock.
export type BrowserRegistration = { databaseName: string; pid: number };
export type RegistrationVerdict =
  | { state: "stale" }                                  // server gone: the file may go
  | { state: "live"; pid: number; command: string }     // leftover server still running
  | { state: "refuse"; reason: string };

const testServerCommand = /(?:^|[\s"'\\/])tools[\\/]identity[\\/]local-server\.mts(?:["'\s]|$)/;

export function judgeBrowserRegistration(m: LocalManifest, value: unknown, process: {
  exists: (pid: number) => boolean; commandLine: (pid: number) => string | null;
}): RegistrationVerdict {
  const control = value as BrowserRegistration | null;
  if (!control || typeof control !== "object" || !Number.isInteger(control.pid) || control.pid <= 0 || typeof control.databaseName !== "string") {
    return { state: "refuse", reason: "the browser test registration is malformed" };
  }
  const record = m.databases.find(d => d.name === control.databaseName);
  if (!record || refuseRecord(m, record)) return { state: "refuse", reason: "the browser test registration does not name a test database in the manifest" };
  if (!process.exists(control.pid)) return { state: "stale" };
  const command = process.commandLine(control.pid);
  if (command === null) return { state: "refuse", reason: `process ${control.pid} exists, but its command could not be read` };
  // The id now belongs to another program: the server is gone. That program is never touched.
  if (!testServerCommand.test(command)) return { state: "stale" };
  return { state: "live", pid: control.pid, command };
}

export function stopProcessCommand(pid: number, platform: NodeJS.Platform = globalThis.process.platform) {
  return platform === "win32" ? `taskkill /PID ${pid} /T /F` : `kill ${pid}`;
}
