import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { Client } from "pg";
import { sessionOptions, withSessionOptions } from "../../src/server/database/session-options.ts";
import { localPreviewPort } from "../../src/server/identity/local-policy.ts";
import { previewIsInactive, recoverStalePreview, stopPreview } from "../identity/preview-control.ts";
import { composeEnvironment, validateComposeConfig } from "./compose.ts";
import { runChild, stopAllChildren } from "./child-runs.ts";
import { RunInterrupts } from "./interrupts.ts";
import { interruptedBeforeReadyLine, runInteractiveServer } from "./interactive-server.ts";
import {
  assertLocalDockerContext, assertNoAmbientDockerHost, assertOwnedContainer, assertOwnedVolume, containerRunRefusal, waitUntilContainerReady,
  type ContainerInspect, type ContainerState, type VolumeInspect,
} from "./owned-resources.ts";
import { registerTestRecords } from "./test-records.ts";
import { operationalFiles, removeLocalSetup } from "./setup-removal.ts";
import { acquireRunLock, commandLine, describeRunLock, liveLockHint, lockedCommands, processExists, readRunLock } from "./run-lock.ts";
import {
  browserRegistrationFile, decideCleanup, disposableStamp, identityCheckRequired, nothingRemoved, notReadyReport, refuseLeftoverCleanup, refuseRecord, registrationFiles,
  developmentDatabaseChecks, judgeBrowserRegistration, stopProcessCommand, type DatabaseFacts,
} from "./test-cleanup.ts";
import {
  assertDatabaseIdentity, databaseUrl, image, manifestPath, readManifest, validateManifest, windowsFeedQaDocker,
  type LocalManifest, type DatabaseRecord,
} from "./targets.ts";

const localDirectory = dirname(manifestPath);
const composeFile = resolve("compose.m1b.yaml");
const bootstrapRole = "usp_m1b_bootstrap";
const runLockPath = resolve(localDirectory, "run.lock");

// Ctrl+C (or a closing console) must not end the process before the finally
// blocks remove this run's test databases. Handled only while the run lock is
// held (interrupts.ts); manual QA keeps its own, and the dev/preview server
// phase has interactive-server.ts.
// Test children run without blocking (child-runs.ts), so the handler runs at
// once and stops their whole process tree; the waiting step then returns.
const interrupts = new RunInterrupts({ stopChildren: stopAllChildren, exit: code => process.exit(code), log: message => console.error(message) });
const stopIfInterrupted = () => interrupts.stopIfInterrupted();

// Only around steps that create test databases; re-entrant within one process.
let runLockDepth = 0, releaseRunLock: (() => void) | null = null;
// Set when taking the lock replaced a stale one (acquireRunLock() logs exactly then).
let staleRunLockReplaced = false;
// Test records already in the manifest when the lock was taken: anything else
// left at the end was this run's and was not removed.
let testRecordsBeforeRun: Set<string> | null = null;
async function withRunLock<T>(command: string, run: () => Promise<T>): Promise<T> {
  if (runLockDepth === 0) {
    releaseRunLock = acquireRunLock(runLockPath, command, { log: message => { staleRunLockReplaced = true; console.log(message); } });
    testRecordsBeforeRun = new Set(readManifest().databases.filter(d => d.kind === "test").map(d => d.name));
    interrupts.install();
  }
  runLockDepth++;
  try { return runLockDepth === 1 ? await interrupts.runToEnd(run) : await run(); }
  finally {
    runLockDepth--;
    if (runLockDepth === 0) { interrupts.uninstall(); releaseRunLock?.(); releaseRunLock = null; }
  }
}
function leftoverRunRecords(): string[] | null {
  if (!testRecordsBeforeRun) return [];
  const before = testRecordsBeforeRun;
  try { return readManifest().databases.filter(d => d.kind === "test" && !before.has(d.name)).map(d => d.name); }
  catch { return null; }
}

function execute(command: string, args: string[], input?: string, env = process.env, timeout?: number) {
  const result = spawnSync(command, args, { input, env, encoding: "utf8", windowsHide: true, timeout });
  if (result.error || result.status !== 0) {
    // Driver/CLI diagnostics may contain URLs, passwords or SQL. Do not echo them.
    throw new Error(`${command === "docker" ? "Docker" : "Local tool"} operation failed; no sensitive diagnostics printed`);
  }
  return result.stdout;
}

function compose(m: LocalManifest, args: string[], inherited = process.env) {
  return execute("docker", ["compose", "--env-file", resolve(localDirectory, "compose.env"), "-p", m.project,
    "-f", composeFile, ...args], undefined, composeEnvironment(m, inherited));
}

function checkCompose(m: LocalManifest, inherited = process.env) {
  validateComposeConfig(JSON.parse(compose(m, ["config", "--format", "json"], inherited)), m);
}

function save(m: LocalManifest) {
  validateManifest(m);
  writeFileSync(manifestPath, JSON.stringify(m, null, 2), { mode: 0o600 });
}

function removeOperationalFiles(options: { runLock?: boolean } = {}) {
  if (localDirectory !== resolve(".cache/m1b")) throw new Error("Local cleanup path mismatch");
  for (const file of operationalFiles) unlinkSync(resolve(localDirectory, file));
  // db:cleanup holds the run lock itself; it goes last, just before the directory.
  if (options.runLock && existsSync(runLockPath)) unlinkSync(runLockPath);
  rmdirSync(localDirectory);
}

// Read-only docker commands; the checks are pure (owned-resources.ts).
function localDocker(m?: LocalManifest) {
  assertNoAmbientDockerHost(process.env.DOCKER_HOST);
  const dockerContext = execute("docker", ["context", "show"]).trim();
  const dockerEndpoint: unknown = JSON.parse(execute("docker", ["context", "inspect", dockerContext,
    "--format", "{{json .Endpoints.docker.Host}}"]));
  return assertLocalDockerContext(dockerContext, dockerEndpoint, m);
}

// PostgreSQL cannot parameterize identifiers in CREATE/DROP/GRANT statements.
// Every identifier originates in the validated manifest, never external input.
function identifier(value: string) {
  if (!/^usp_m1b_[a-z0-9_]+$/.test(value)) throw new Error("Invalid local SQL identifier");
  return `"${value}"`;
}

function sqlLiteral(value: string) {
  // Used only for generated owner/database names and random hexadecimal passwords.
  if (!/^[a-z0-9_]+$/.test(value)) throw new Error("Invalid local SQL literal");
  return `'${value}'`;
}

function psql(m: LocalManifest, database: string, sql: string) {
  // The same session options as every other connection (UTC pin, PGOPTIONS kept).
  return execute("docker", ["exec", "-i", "-e", `PGOPTIONS=${sessionOptions()}`, m.container, "psql", "--no-psqlrc", "--username", bootstrapRole,
    "--dbname", database, "--set", "ON_ERROR_STOP=1", "--tuples-only", "--no-align"], sql);
}

function verifyResources(m: LocalManifest) {
  validateManifest(m);
  localDocker(m);
  const id = assertOwnedContainer(m, JSON.parse(execute("docker", ["inspect", "--type", "container", m.container])) as ContainerInspect[]);
  assertOwnedVolume(m, JSON.parse(execute("docker", ["volume", "inspect", m.volume])) as VolumeInspect[]);
  return id;
}

// Read-only: the container's run state, judged by owned-resources.ts → containerRunRefusal().
// timeout: for the health wait, so one hung read cannot outlast it.
function containerState(m: LocalManifest, timeout?: number): ContainerState {
  return JSON.parse(execute("docker", ["inspect", "--type", "container", "--format", "{{json .State}}", m.container], undefined, process.env, timeout)) as ContainerState;
}

// The only way a run adds test-database records (test-records.ts): the
// container is checked first, so a run on a stopped container refuses before
// it writes anything its own cleanup could not remove.
function registerRunRecords(m: LocalManifest, records: DatabaseRecord[]) {
  registerTestRecords(m, records, { containerState: () => containerState(m), save });
}

// db:status: the same check, without writing anything. (cleanTests() and
// manualQa() → verify() call containerRunRefusal() directly, for their own messages.)
function requireRunningContainer(m: LocalManifest) {
  const refusal = containerRunRefusal(containerState(m));
  if (refusal) throw new Error(`The project database container ${m.container} ${refusal}.`);
}

async function ensurePortFree(port: number, label = "Project-local PostgreSQL") {
  await new Promise<void>((accept, reject) => {
    const server = createServer();
    server.once("error", () => reject(new Error(`${label} port is occupied or reserved`)));
    server.listen(port, "127.0.0.1", () => server.close(() => accept()));
  });
}

function checkNoExistingResources(m: LocalManifest) {
  const containers = execute("docker", ["ps", "-a", "--format", "{{.Names}}\t{{.Label \"com.docker.compose.project\"}}"]);
  const volumes = execute("docker", ["volume", "ls", "--format", "{{.Name}}\t{{.Label \"com.docker.compose.project\"}}"]);
  if (containers.split("\n").some((line) => line.split("\t")[0] === m.container || line.split("\t")[1] === m.project) ||
    volumes.split("\n").some((line) => line.split("\t")[0] === m.volume || line.split("\t")[1] === m.project)) {
    throw new Error("Refusing to adopt pre-existing local resources");
  }
}

function initializeRoles(m: LocalManifest) {
  const migration = identifier(m.migrationRole);
  const runtime = identifier(m.runtimeRole);
  psql(m, "postgres", `CREATE ROLE ${migration} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION
    PASSWORD ${sqlLiteral(m.migrationPassword)};
    CREATE ROLE ${runtime} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION
    PASSWORD ${sqlLiteral(m.runtimePassword)};
    REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;`);
}

async function createDatabase(m: LocalManifest, record: DatabaseRecord) {
  await stopIfInterrupted();
  verifyResources(m);
  // Refuse any existing name; a partial setup is never silently adopted or reset.
  if (psql(m, "postgres", `SELECT datname FROM pg_database WHERE datname = ${sqlLiteral(record.name)};`).trim()) {
    throw new Error("Refusing to adopt an existing database");
  }
  psql(m, "postgres", `CREATE DATABASE ${identifier(record.name)} OWNER ${identifier(bootstrapRole)}
    TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'PG_UNICODE_FAST';${record.kind === "test" ? `
    COMMENT ON DATABASE ${identifier(record.name)} IS ${sqlLiteral(disposableStamp)};` : ""}
    REVOKE ALL ON DATABASE ${identifier(record.name)} FROM PUBLIC;
    GRANT CONNECT ON DATABASE ${identifier(record.name)} TO ${identifier(m.migrationRole)}, ${identifier(m.runtimeRole)};`);
  psql(m, record.name, `REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT USAGE, CREATE ON SCHEMA public TO ${identifier(m.migrationRole)};
    GRANT USAGE ON SCHEMA public TO ${identifier(m.runtimeRole)};
    CREATE SCHEMA __m1b;
    REVOKE ALL ON SCHEMA __m1b FROM PUBLIC;
    CREATE TABLE __m1b.guard (singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton), owner text NOT NULL, database text NOT NULL);
    INSERT INTO __m1b.guard (owner, database) VALUES (${sqlLiteral(m.owner)}, ${sqlLiteral(record.name)});
    GRANT USAGE ON SCHEMA __m1b TO ${identifier(m.migrationRole)}, ${identifier(m.runtimeRole)};
    GRANT SELECT ON __m1b.guard TO ${identifier(m.migrationRole)}, ${identifier(m.runtimeRole)};`);
  record.ready = true;
  save(m);
  await assertDatabaseIdentity(databaseUrl(m, record.name, "migration"), m, "migration");
}

async function migrate(m: LocalManifest, name: string) {
  await stopIfInterrupted();
  verifyResources(m);
  const url = databaseUrl(m, name, "migration");
  await assertDatabaseIdentity(url, m, "migration");
  execute(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], undefined,
    { ...process.env, M1B_MIGRATION_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" });
  // Runtime can manipulate only these records, never the marker or migration history.
  psql(m, name, `GRANT EXECUTE ON FUNCTION public.usp_email_lower_v17(text) TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "User", "Profile", "EmailOwnershipChallenge" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, email, "emailKey", "createdAt", "updatedAt") ON "User" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("userId", "displayName", "createdAt", "updatedAt") ON "Profile" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "userId", "emailKey", "tokenDigest", "createdAt", "expiresAt") ON "EmailOwnershipChallenge" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("emailVerifiedAt", "updatedAt") ON "User" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("displayName", "updatedAt") ON "Profile" TO ${identifier(m.runtimeRole)};
    -- Prisma materializes @default(false) in the upsert INSERT, including its
    -- conflict/update path. Keep that INSERT privilege; never update the flag.
    GRANT INSERT ("directoryVisible") ON "Profile" TO ${identifier(m.runtimeRole)};
    REVOKE UPDATE ("directoryVisible") ON "Profile" FROM ${identifier(m.runtimeRole)};
    GRANT UPDATE ("consumedAt", "revokedAt") ON "EmailOwnershipChallenge" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("browserDigest") ON "EmailOwnershipChallenge" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "Session", "IdentityRateLimit" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "userId", "tokenDigest", "createdAt", "expiresAt") ON "Session" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("revokedAt") ON "Session" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("keyDigest", "startedAt", hits) ON "IdentityRateLimit" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("startedAt", hits) ON "IdentityRateLimit" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "Community", "CommunityMembership" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "ownerId", name, description, visibility, "createdAt", "submissionKey") ON "Community" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("communityId", "userId", status, "createdAt") ON "CommunityMembership" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE (status) ON "CommunityMembership" TO ${identifier(m.runtimeRole)};
    GRANT DELETE ON "CommunityMembership" TO ${identifier(m.runtimeRole)};
    GRANT SELECT, DELETE ON "CommunityVisit" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("userId", "communityId", "lastViewedAt") ON "CommunityVisit" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("lastViewedAt") ON "CommunityVisit" TO ${identifier(m.runtimeRole)};
    -- Saved posts: insert and remove one's own rows; no column is ever updated.
    GRANT SELECT, DELETE ON "SavedPost" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("userId", "postId", "createdAt") ON "SavedPost" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "PostVote", "CommentVote" TO ${identifier(m.runtimeRole)};
    REVOKE DELETE ON "PostVote", "CommentVote" FROM ${identifier(m.runtimeRole)};
    GRANT INSERT ("postId", "userId", "createdAt", value, "firstUpvotedAt") ON "PostVote" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("commentId", "userId", "createdAt", value, "firstUpvotedAt") ON "CommentVote" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE (value, "firstUpvotedAt") ON "PostVote", "CommentVote" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "Comment" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "postId", "authorId", "submissionKey", body, "createdAt", "rootId", "replyToId") ON "Comment" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "Notification", "NotificationPreference" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "recipientId", "postId", "commentId", "eventKey", kind, "createdAt") ON "Notification" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE ("readAt") ON "Notification" TO ${identifier(m.runtimeRole)};
    GRANT INSERT ("userId", announcements, replies, upvotes) ON "NotificationPreference" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE (announcements, replies, upvotes) ON "NotificationPreference" TO ${identifier(m.runtimeRole)};
    GRANT SELECT ON "Post" TO ${identifier(m.runtimeRole)};
    GRANT SELECT, INSERT ON "DirectConversation", "DirectMessage" TO ${identifier(m.runtimeRole)};
    GRANT UPDATE (state, "pendingMessages", "firstBlocked", "secondBlocked", "lastMessageAt", "firstReadAt", "secondReadAt") ON "DirectConversation" TO ${identifier(m.runtimeRole)};
    GRANT INSERT (id, "communityId", "authorId", "submissionKey", type, title, body, "resourceUrl", "createdAt") ON "Post" TO ${identifier(m.runtimeRole)};`);
  console.log(`Reviewed migration history applied: ${name}`);
}

// Read-only facts for the cleanup decision, from the verified owned container.
function readDatabaseFacts(m: LocalManifest, name: string): DatabaseFacts {
  verifyResources(m);
  const row = psql(m, "postgres", `SELECT json_build_object('stamp', shobj_description(oid, 'pg_database'))::text
    FROM pg_database WHERE datname = ${sqlLiteral(name)};`).trim();
  if (!row) return { exists: false, stamp: null, marker: null, tables: 0, connections: 0 };
  const { stamp } = JSON.parse(row) as { stamp: string | null };
  const tables = Number(psql(m, name, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema');`).trim());
  // The guard table must be checked first: a query naming a missing table fails to parse.
  const hasGuard = psql(m, name, "SELECT to_regclass('__m1b.guard') IS NOT NULL;").trim() === "t";
  const markerRow = hasGuard ? psql(m, name, "SELECT json_build_object('owner', owner, 'database', database)::text FROM __m1b.guard;").trim() : "";
  const marker = markerRow ? JSON.parse(markerRow) as { owner: string; database: string } : null;
  // Counted last, after this function's own sessions to the database have closed.
  // Client sessions only: autovacuum and other background workers do not block a DROP.
  const connections = Number(psql(m, "postgres", `SELECT count(*) FROM pg_stat_activity
    WHERE datname = ${sqlLiteral(name)} AND backend_type = 'client backend' AND pid <> pg_backend_pid();`).trim());
  if (!Number.isInteger(tables) || !Number.isInteger(connections)) throw new Error("Could not read the test database's state");
  return { exists: true, stamp, marker, tables, connections };
}

// The only place that drops a database. Every test database, whether this run's
// own or a leftover, goes through the same five development-database checks
// (tools/database/test-cleanup.ts) after the container check.
async function removeTestDatabase(m: LocalManifest, record: DatabaseRecord) {
  verifyResources(m);
  // Refuse the development record (and any non-test record) before any SQL.
  const recordRefusal = refuseRecord(m, record);
  if (recordRefusal) throw new Error(`Refusing to remove ${record.name}: ${recordRefusal}`);
  // One read of the facts serves both steps below, so a database that is gone
  // when the identity check is skipped is also gone for the decision: without
  // the check, only the manifest record can go, never a database.
  const facts = readDatabaseFacts(m, record.name);
  if (identityCheckRequired(record, facts)) await assertDatabaseIdentity(databaseUrl(m, record.name, "migration"), m, "migration");
  const decision = decideCleanup(m, record, facts);
  if (decision.action === "refuse") throw new Error(`Refusing to remove ${record.name}: ${decision.reason}`);
  // No FORCE: lingering connections cause a failure, not destructive termination.
  if (decision.action === "drop") psql(m, "postgres", `DROP DATABASE ${identifier(record.name)};`);
  m.databases = m.databases.filter((d) => d !== record);
  save(m);
  console.log(decision.action === "drop" ? `Removed owned disposable database: ${record.name}` : `Removed manifest record ${record.name} (${decision.reason})`);
}

// For a run's finally block: remove each of its own records, finished or not,
// and keep going after a failure so one problem does not strand the others.
// Tracked, so an interrupted run says "removed" only when every cleanup finished.
async function discardRunDatabases(m: LocalManifest, records: DatabaseRecord[]) {
  await interrupts.trackCleanup(async () => {
    const failed: string[] = [];
    for (const record of records) {
      if (!m.databases.includes(record)) continue; // never registered, or already removed
      try { await removeTestDatabase(m, record); }
      catch (error) {
        failed.push(record.name);
        console.error(error instanceof Error ? error.message : "Test database cleanup failed");
      }
    }
    if (failed.length) throw new Error(`Test database cleanup incomplete (${failed.join(", ")}); check with npm run db:clean-tests`);
  });
}

async function reviewMigration(m: LocalManifest) {
  verifyResources(m);
  if (!m.databases.some((record) => record.kind === "development" && record.ready)) throw new Error("A ready owned development database is required for migration review");
  // Compare the entire replayed history, including additive migrations, against
  // the current Prisma schema. Only a newly owned disposable DB is mutated.
  // No shadow/reset workflow or hand-maintained final-schema snapshot.
  const record: DatabaseRecord = { name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false };
  registerRunRecords(m, [record]);
  const output = resolve(".cache/m2-reviewed-generated.sql");
  if (existsSync(output)) unlinkSync(output); // A stale artifact cannot establish successful generation.
  try {
    await createDatabase(m, record);
    await migrate(m, record.name);
    const url = databaseUrl(m, record.name, "migration");
    await assertDatabaseIdentity(url, m, "migration");
    execute(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-config-datasource",
      "--to-schema", "prisma/schema.prisma", "--script", "--output", output], undefined,
      { ...process.env, M1B_MIGRATION_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" });
    if (!existsSync(output)) throw new Error("Migration generation produced no artifact; review failed");
    if (readFileSync(output, "utf8").replace(/^--.*$/gm, "").trim()) {
      throw new Error("Current Prisma schema differs from replayed migration history; inspect SQL before proceeding");
    }
    console.log("Complete migration history matches current Prisma tables/indexes/foreign keys; custom SQL checks reviewed separately");
  } finally { await discardRunDatabases(m, [record]); }
}

async function setup(feedQaWindowsSnapshot?: string) {
  if (existsSync(manifestPath)) throw new Error("Local manifest already exists; inspect status instead of adopting/resetting resources");
  const docker = localDocker();
  if (feedQaWindowsSnapshot && (docker.dockerContext !== windowsFeedQaDocker.dockerContext ||
      docker.dockerEndpoint !== windowsFeedQaDocker.dockerEndpoint ||
      execute("docker", ["info", "--format", "{{.OSType}}"]).trim() !== "linux" ||
      execute("docker", ["image", "inspect", windowsFeedQaDocker.image, "--format", "{{.Id}}"]).trim() !== windowsFeedQaDocker.imageDigest)) {
    throw new Error("Windows Feed QA requires the local Docker Desktop Linux engine and its reviewed cached image");
  }
  execute("docker", ["info", "--format", "{{.ServerVersion}}"]);
  execute("docker", ["compose", "version"]);
  const owner = randomBytes(6).toString("hex");
  const project = `usp-m1b-${owner}`;
  const prefix = `usp_m1b_${owner}`;
  const m: LocalManifest = {
    version: 1, root: resolve("."), owner, project, container: `${project}-postgres`, containerId: null,
    ...docker,
    volume: `${project}-data`,
    port: feedQaWindowsSnapshot ? windowsFeedQaDocker.port : 55432,
    image: feedQaWindowsSnapshot ? windowsFeedQaDocker.image : image,
    ...(feedQaWindowsSnapshot ? { feedQaWindowsSnapshot } : {}),
    migrationRole: `${prefix}_migrate`, migrationPassword: randomBytes(32).toString("hex"),
    runtimeRole: `${prefix}_runtime`, runtimePassword: randomBytes(32).toString("hex"),
    databases: [{ name: `${prefix}_dev`, kind: "development", ready: false }],
  };
  validateManifest(m);
  await ensurePortFree(m.port);
  checkNoExistingResources(m);
  mkdirSync(localDirectory, { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(m, null, 2), { flag: "wx", mode: 0o600 });
  writeFileSync(resolve(localDirectory, "bootstrap-password"), randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  writeFileSync(resolve(localDirectory, "compose.env"),
    `M1B_OWNER=${m.owner}\nM1B_CONTAINER=${m.container}\nM1B_VOLUME=${m.volume}\nM1B_PORT=${m.port}\n`, { flag: "wx", mode: 0o600 });
  try {
    checkCompose(m);
    // Check the same authoritative names again immediately before provisioning.
    checkNoExistingResources(m);
  } catch (error) {
    // Preflight performs no Docker mutation. Remove only this setup's files.
    removeOperationalFiles();
    throw error;
  }
  compose(m, ["up", "-d", "--wait", "--wait-timeout", "90",
    ...(feedQaWindowsSnapshot ? ["--pull", "never"] : []), "postgres"]);
  m.containerId = verifyResources(m);
  save(m);
  initializeRoles(m);
  await createDatabase(m, m.databases[0]);
  console.log(`Dedicated PostgreSQL ready: ${m.container}; loopback port ${m.port}; ${m.databases[0].name}`);
}

async function test(m: LocalManifest) {
  verifyResources(m);
  // Two complete-history databases and populated Unicode/M2/community/posts upgrade fixtures.
  const records: DatabaseRecord[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(() => ({
    name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false,
  }));
  registerRunRecords(m, records);
  try {
    for (const [index, record] of records.entries()) {
      await createDatabase(m, record);
      if (index < 2 || index === 9 || index === 12) await migrate(m, record.name);
    }
    const result = await runChild(["node_modules/vitest/vitest.mjs", "run", "--config", "vitest.database.config.mjs"], {
      env: { ...process.env, M1B_TEST_DATABASE: records[0].name, M1B_REPLAY_DATABASE: records[1].name,
        M1B_UPGRADE_DATABASE: records[2].name, M2_UPGRADE_DATABASE: records[3].name, M3_UPGRADE_DATABASE: records[4].name, M3_POSTS_UPGRADE_DATABASE: records[5].name, M3_COMMENTS_UPGRADE_DATABASE: records[6].name, M3_VOTES_UPGRADE_DATABASE: records[7].name, M3_NOTIFICATIONS_UPGRADE_DATABASE: records[8].name, M4_ARCHIVE_DATABASE: records[9].name, M4_PEOPLE_UPGRADE_DATABASE: records[10].name, M4_MESSAGING_UPGRADE_DATABASE: records[11].name, M4_FEED_DATABASE: records[12].name, M5_VISITS_UPGRADE_DATABASE: records[13].name, M6_SAVED_UPGRADE_DATABASE: records[14].name, M7_COMMUNITY_KEY_UPGRADE_DATABASE: records[15].name },
    });
    if (result.error || result.status !== 0) throw new Error("Disposable PostgreSQL tests failed");
    await stopIfInterrupted();
    // Reapply to the populated first DB, and prove its synthetic records survive.
    const url = databaseUrl(m, records[0].name, "runtime");
    await assertDatabaseIdentity(url, m, "runtime");
    const client = new Client(withSessionOptions({ connectionString: url, connectionTimeoutMillis: 5000 }));
    await client.connect();
    try {
      const before = await client.query('SELECT id, email, "emailKey" FROM "User" ORDER BY id');
      const profilesBefore = await client.query('SELECT * FROM "Profile" ORDER BY "userId"');
      const communityBefore = await client.query('SELECT * FROM "Community" ORDER BY id');
      const postBefore = await client.query('SELECT * FROM "Post" ORDER BY id');
      const commentBefore = await client.query('SELECT * FROM "Comment" ORDER BY id');
      const postVotesBefore = await client.query('SELECT * FROM "PostVote" ORDER BY "postId", "userId"');
      const commentVotesBefore = await client.query('SELECT * FROM "CommentVote" ORDER BY "commentId", "userId"');
      const notificationsBefore = await client.query('SELECT * FROM "Notification" ORDER BY id');
      const preferencesBefore = await client.query('SELECT * FROM "NotificationPreference" ORDER BY "userId"');
      const membershipBefore = await client.query('SELECT * FROM "CommunityMembership" ORDER BY "communityId", "userId"');
      const conversationsBefore = await client.query('SELECT * FROM "DirectConversation" ORDER BY id');
      const messagesBefore = await client.query('SELECT * FROM "DirectMessage" ORDER BY id');
      const visitsBefore = await client.query('SELECT * FROM "CommunityVisit" ORDER BY "userId", "communityId"');
      const savedBefore = await client.query('SELECT * FROM "SavedPost" ORDER BY "userId", "postId"');
      await migrate(m, records[0].name);
      const after = await client.query('SELECT id, email, "emailKey" FROM "User" ORDER BY id');
      const profilesAfter = await client.query('SELECT * FROM "Profile" ORDER BY "userId"');
      const communityAfter = await client.query('SELECT * FROM "Community" ORDER BY id');
      const postAfter = await client.query('SELECT * FROM "Post" ORDER BY id');
      const commentAfter = await client.query('SELECT * FROM "Comment" ORDER BY id');
      const postVotesAfter = await client.query('SELECT * FROM "PostVote" ORDER BY "postId", "userId"');
      const commentVotesAfter = await client.query('SELECT * FROM "CommentVote" ORDER BY "commentId", "userId"');
      const notificationsAfter = await client.query('SELECT * FROM "Notification" ORDER BY id');
      const preferencesAfter = await client.query('SELECT * FROM "NotificationPreference" ORDER BY "userId"');
      const membershipAfter = await client.query('SELECT * FROM "CommunityMembership" ORDER BY "communityId", "userId"');
      const conversationsAfter = await client.query('SELECT * FROM "DirectConversation" ORDER BY id');
      const messagesAfter = await client.query('SELECT * FROM "DirectMessage" ORDER BY id');
      const visitsAfter = await client.query('SELECT * FROM "CommunityVisit" ORDER BY "userId", "communityId"');
      const savedAfter = await client.query('SELECT * FROM "SavedPost" ORDER BY "userId", "postId"');
      if (!savedBefore.rows.length || JSON.stringify(savedBefore.rows) !== JSON.stringify(savedAfter.rows)) {
        throw new Error("Migration reapplication changed synthetic saved posts");
      }
      if (!visitsBefore.rows.length || JSON.stringify(visitsBefore.rows) !== JSON.stringify(visitsAfter.rows)) {
        throw new Error("Migration reapplication changed synthetic community visits");
      }
      if (!messagesBefore.rows.length || JSON.stringify([conversationsBefore.rows, messagesBefore.rows]) !== JSON.stringify([conversationsAfter.rows, messagesAfter.rows])) {
        throw new Error("Migration reapplication changed synthetic correspondence");
      }
      if (!before.rows.length || !communityBefore.rows.length || !membershipBefore.rows.length || !postBefore.rows.length ||
          !commentBefore.rows.length || !postVotesBefore.rows.length || !commentVotesBefore.rows.length ||
          JSON.stringify([before.rows, profilesBefore.rows, communityBefore.rows, membershipBefore.rows, postBefore.rows, commentBefore.rows, postVotesBefore.rows, commentVotesBefore.rows, notificationsBefore.rows, preferencesBefore.rows]) !==
          JSON.stringify([after.rows, profilesAfter.rows, communityAfter.rows, membershipAfter.rows, postAfter.rows, commentAfter.rows, postVotesAfter.rows, commentVotesAfter.rows, notificationsAfter.rows, preferencesAfter.rows])) {
        throw new Error("Migration reapplication changed synthetic data");
      }
      console.log("Migration reapplication preserved populated user, community, membership, post, comment and vote records");
    } finally { await client.end(); }
  } finally {
    await discardRunDatabases(m, records);
  }
}

const evidenceTestFiles = {
  integration: "tests/database/evidence.test.ts",
  questions: "tests/database/evidence-questions.test.ts",
  quality: "tests/database/evidence-quality.test.ts",
  "query-preparation": "tests/database/evidence-quality.test.ts",
  "query-holdout": "tests/database/evidence-query-holdout.test.ts",
  ranking: "tests/database/evidence-ranking.test.ts",
  "ranking-security": "tests/database/evidence-ranking.test.ts",
  "ranking-holdout": "tests/database/evidence-ranking-holdout.test.ts",
  "comment-selection": "tests/database/evidence-comment.test.ts",
} as const;
async function evidenceTest(m: LocalManifest, mode: keyof typeof evidenceTestFiles = "integration") {
  verifyResources(m);
  // This closure owns exactly one newly generated record. Existing registered
  // test/development targets can never become its preparation or cleanup target.
  // It never starts the container: registerRunRecords() refuses a stopped one.
  const record: DatabaseRecord = { name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false };
  registerRunRecords(m, [record]);
  const output = resolve(`.cache/m5-evidence-schema-${record.name}.sql`);
  try {
    await createDatabase(m, record);
    await migrate(m, record.name);
    const url = databaseUrl(m, record.name, "migration");
    await assertDatabaseIdentity(url, m, "migration");
    await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
    execute(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-config-datasource",
      "--to-schema", "prisma/schema.prisma", "--script", "--output", output], undefined,
      { ...process.env, M1B_MIGRATION_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" });
    if (!existsSync(output) || readFileSync(output, "utf8").replace(/^--.*$/gm, "").trim()) throw new Error("Fresh evidence target schema does not match the checked-in schema");
    console.log(`Fresh evidence target identity, restricted roles and schema verified: ${record.name}`);
    const evaluate = mode === "quality" || mode === "query-preparation" || mode === "query-holdout";
    const file = evidenceTestFiles[mode];
    const result = await runChild(["node_modules/vitest/vitest.mjs", "run", "--config", "vitest.database.config.mjs", file], {
      env: { ...process.env, M5_EVIDENCE_DATABASE: record.name, M5_EVIDENCE_EVALUATION: evaluate ? "1" : "0",
        M5_QUERY_PREPARATION_EXPERIMENT: mode === "query-preparation" ? "1" : "0",
        M5_RANKING_EXPERIMENT: mode === "ranking" || mode === "ranking-security" ? "1" : "0",
        M5_RANKING_SECURITY_ONLY: mode === "ranking-security" ? "1" : "0",
        M5_RANKING_HOLDOUT: mode === "ranking-holdout" ? "1" : "0",
        M5_COMMENT_SELECTION: mode === "comment-selection" ? "1" : "0",
        M5_QUERY_HOLDOUT_VALIDATION: mode === "query-holdout" ? "1" : "0" },
    });
    if (result.error || result.status !== 0) throw new Error("Focused evidence PostgreSQL tests failed"); await stopIfInterrupted();
  } finally {
    if (existsSync(output)) unlinkSync(output);
    await discardRunDatabases(m, [record]);
  }
}


async function feedTest(m: LocalManifest) {
  verifyResources(m);
  const record: DatabaseRecord = { name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false };
  registerRunRecords(m, [record]); // Refuses a name already registered (no adoption).
  try {
    await createDatabase(m, record); await migrate(m, record.name);
    await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
    const output = resolve(".cache/m4-feed-schema.sql");
    execute(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--script", "--output", output], undefined,
      { ...process.env, M1B_MIGRATION_URL: databaseUrl(m, record.name, "migration"), PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" });
    if (readFileSync(output, "utf8").replace(/^--.*$/gm, "").trim()) throw new Error("Feed target schema mismatch");
    const result = await runChild(["node_modules/vitest/vitest.mjs", "run", "--config", "vitest.database.config.mjs", "tests/database/feed.test.ts"], {
      env: { ...process.env, M4_FEED_DATABASE: record.name },
    });
    if (result.error || result.status !== 0) throw new Error("Feed PostgreSQL tests failed"); await stopIfInterrupted();
  } finally { await discardRunDatabases(m, [record]); }
}

async function manualQa(m: LocalManifest, operation: "start" | "status" | "stop", feed?: { snapshot: string; fixture?: "empty" | "seeded"; windows?: true }) {
  // Load manual-only code only for these explicit commands. Existing automated
  // commands keep their exact selection, lifecycle and migration-review paths.
  const { runManualSession } = await import("../testing/manual-session.mts");
  const guest = feed && !feed.windows ? await import("../testing/feed-qa-guest.mts") : undefined;
  const windows = feed?.windows ? await import("../testing/feed-qa-windows.mts") : undefined;
  function checkCampaign(manifest: LocalManifest) {
    guest?.assertFeedQaGuest();
    guest?.assertFeedQaEngine(manifest);
    windows?.assertFeedQaWindows();
    windows?.assertWindowsFeedQaManifest(manifest, feed!.snapshot);
  }
  const currentManifest = () => {
    const current = readManifest();
    if (current.owner !== m.owner || current.containerId !== m.containerId || current.root !== m.root) throw new Error("Manual QA manifest identity changed");
    return current;
  };
  await runManualSession(operation, m, {
    verify() {
      const current = currentManifest(); checkCampaign(current); verifyResources(current);
      const refusal = current.containerId ? containerRunRefusal(containerState(current)) : "has no recorded container ID";
      if (refusal) throw new Error(`Manual QA requires the existing owned PostgreSQL container to be healthy; no automatic resume. The container ${current.container} ${refusal}.`);
    },
    register(record) {
      if (JSON.stringify(currentManifest()) !== JSON.stringify(m) || record.kind !== "test" || record.ready ||
          !new RegExp(`^usp_m1b_${m.owner}_test_[a-f0-9]{12}$`).test(record.name) || m.databases.some(row => row.name === record.name)) {
        throw new Error("Manual QA refuses a changed manifest or existing database name");
      }
      registerRunRecords(m, [record]);
    },
    async create(record, marker) {
      checkCampaign(currentManifest());
      if (!/^mqa_[a-f0-9]{32}$/.test(marker)) throw new Error("Invalid manual creation marker");
      await createDatabase(m, record); // Refuses an existing database, including unregistered ones.
      psql(m, "postgres", `COMMENT ON DATABASE ${identifier(record.name)} IS ${sqlLiteral(marker)};`);
    },
    migrate: name => { checkCampaign(currentManifest()); return migrate(m, name); },
    async remove(name) {
      // Reload rather than overwriting a stale long-lived manifest snapshot.
      const current = currentManifest(), record = current.databases.find(row => row.name === name && row.kind === "test" && row.ready);
      checkCampaign(current);
      if (!record) throw new Error("Manual cleanup target is not registered and ready");
      await removeTestDatabase(current, record);
    },
    connections(name) {
      const current = currentManifest(); verifyResources(current);
      return Number(psql(current, "postgres", `SELECT count(*) FROM pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_backend_pid()${name ? ` AND datname=${sqlLiteral(name)}` : ""};`).trim());
    },
    portFree: candidate => ensurePortFree(candidate, "Manual QA application"),
  }, feed);
}

async function feedManualQa(command: string) {
  const { assertFeedQaGuest } = await import("../testing/feed-qa-guest.mts");
  const { verifyFeedSnapshot } = await import("../testing/feed-qa-snapshot.mts");
  assertFeedQaGuest(); // Before manifest access or any Docker call.
  const snapshot = verifyFeedSnapshot(process.env.FEED_QA_MANIFEST_SHA256);
  const operation = command === "feed-manual-status" ? "status" : command === "feed-manual-stop" ? "stop" : "start";
  const fixture = operation === "start" ? command === "feed-manual-empty" ? "empty" : "seeded" : undefined;
  await manualQa(readManifest(), operation, { snapshot, fixture });
}

async function windowsFeedManualQa(command: string) {
  const { assertFeedQaWindows, assertWindowsFeedQaManifest, withWindowsFeedQaLock } = await import("../testing/feed-qa-windows.mts");
  const { verifyFeedSnapshot } = await import("../testing/feed-qa-snapshot.mts");
  assertFeedQaWindows();
  const snapshot = verifyFeedSnapshot(process.env.FEED_QA_MANIFEST_SHA256);
  if (command === "feed-windows-setup") {
    await withWindowsFeedQaLock(() => setup(snapshot));
    return;
  }
  const manifest = readManifest();
  assertWindowsFeedQaManifest(manifest, snapshot);
  verifyResources(manifest);
  if (command === "feed-windows-cleanup") {
    await withWindowsFeedQaLock(async () => {
      const current = readManifest();
      assertWindowsFeedQaManifest(current, snapshot);
      if (current.containerId !== manifest.containerId ||
          current.databases.length !== 1 || !current.databases[0].ready || current.databases[0].kind !== "development" ||
          [".cache/manual-qa.json", ".cache/m2-preview.json", ".cache/m2-preview-check.json", ".cache/m2-browser.json"].some(existsSync)) {
        throw new Error("Windows Feed QA cleanup requires the idle owned scaffold; use the phase stop command first");
      }
      await ensurePortFree(3201, "Windows Feed QA application");
      verifyResources(current);
      if (psql(current, "postgres", "SELECT count(*) FROM pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_backend_pid();").trim() !== "0") {
        throw new Error("Windows Feed QA has active database clients; cleanup refused");
      }
      await cleanup(current);
    });
    return;
  }
  const operation = command === "feed-windows-status" ? "status" : command === "feed-windows-stop" ? "stop" : "start";
  const fixture = operation === "start" ? command === "feed-windows-empty" ? "empty" : "seeded" : undefined;
  await manualQa(manifest, operation, { snapshot, fixture, windows: true });
}

function readOrdinaryManifest() {
  const manifest = readManifest();
  if (manifest.feedQaWindowsSnapshot) throw new Error("Use the dedicated Windows Feed QA commands for this campaign");
  return manifest;
}

async function identityBrowser(m: LocalManifest) {
  // The empty-discovery checkpoint needs a pristine target even when comments
  // run before communities. Keep all assertions, with separate fixture scopes.
  for (const group of ["empty", "main", "archive", "messaging", "feed"] as const) await identityBrowserGroup(m, group);
}
// UI rebuild Stage 1: the app shell and the specs rewritten with it. The full
// main group also runs these files.
const shellSpecs = ["tests/e2e/shell.spec.ts", "tests/e2e/search.spec.ts", "tests/e2e/people.spec.ts"];
// Focused main-group run for rewriting or de-flaking one spec without the full
// suite: USP_E2E_SPECS (comma-separated tests/e2e spec files), optional
// USP_E2E_GREP (test title pattern) and USP_E2E_REPEAT (1-20 runs of each test).
function focusedBrowserArguments(): string[] {
  const specs = (process.env.USP_E2E_SPECS ?? "").split(",").map(spec => spec.trim()).filter(Boolean);
  if (specs.length === 0) throw new Error("Set USP_E2E_SPECS to one or more tests/e2e/*.spec.ts files");
  for (const spec of specs) if (!/^tests\/e2e\/[a-z0-9-]+\.spec\.ts$/.test(spec) || !existsSync(resolve(spec))) throw new Error(`Unknown browser spec: ${spec}`);
  return [...specs, ...grepAndRepeatArguments(), "--project=chromium"];
}
// Optional USP_E2E_GREP and USP_E2E_REPEAT, for the focused and shell groups
// (the shell group's specs are not in the main group the focused run uses).
function grepAndRepeatArguments(): string[] {
  const repeat = Number(process.env.USP_E2E_REPEAT ?? "1");
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 20) throw new Error("USP_E2E_REPEAT must be an integer from 1 to 20");
  const grep = process.env.USP_E2E_GREP;
  // Say so whenever a filter or repeat is active, so a value left in the
  // shell from an earlier run never narrows or repeats a full gate silently.
  if (grep || repeat !== 1) console.log(`Browser run narrowed: USP_E2E_GREP=${grep ? JSON.stringify(grep) : "(none)"}, USP_E2E_REPEAT=${repeat}`);
  return [...(grep ? ["--grep", grep] : []), `--repeat-each=${repeat}`];
}
async function identityBrowserGroup(m: LocalManifest, group: "empty" | "main" | "archive" | "messaging" | "zoom" | "feed" | "components" | "shell" | "focus") {
  verifyResources(m);
  const zoomOnly = group === "zoom";
  const controlPath = resolve(".cache/m2-browser.json");
  if (existsSync(controlPath)) throw new Error("Existing identity browser control file requires inspection; not overwritten");
  if (zoomOnly) await ensurePortFree(3100, "Zoom browser application");
  const testArguments: string[] = [];
  if (zoomOnly) {
    testArguments.push("tests/e2e/ui-zoom.spec.ts",
      "--grep", "(?:en|ar): real 200% and 400% browser zoom retains reflow and form navigation$",
      "--project=chromium", "--workers=1", "--retries=0", "--max-failures=1");
  }
  // UI rebuild component preview only; the full main group also runs this spec.
  if (group === "components") testArguments.push("tests/e2e/ui-components.spec.ts", "--project=chromium");
  if (group === "shell") testArguments.push(...shellSpecs, ...grepAndRepeatArguments(), "--project=chromium");
  // The Playwright config treats "focus" like the main group.
  if (group === "focus") testArguments.push(...focusedBrowserArguments());
  const record: DatabaseRecord = { name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false };
  registerRunRecords(m, [record]); // Refuses a name already registered (no adoption).
  try {
    // Only after the record is registered: a refused run creates no evidence folder.
    if (zoomOnly) {
      mkdirSync(resolve("test-results"), { recursive: true });
      const output = mkdtempSync(resolve("test-results/zoom-"));
      testArguments.push("--output", output);
      console.log(`Focused EN/AR native zoom evidence: ${output}`);
    }
    await createDatabase(m, record);
    await migrate(m, record.name);
    const result = await runChild(["tools/testing/run-playwright.mts", "test", ...testArguments], {
      env: { ...process.env, M2_IDENTITY_E2E: "1", M2_BROWSER_GROUP: group, M2_BROWSER_DATABASE: record.name },
      // The opt-in manual helper pauses in the Playwright Inspector and needs the console.
      inheritStdio: process.env.USP_MANUAL_REVIEW === "1" && !process.env.CI,
    });
    if (result.error || result.status !== 0) throw new Error("Identity browser tests failed");
    await stopIfInterrupted();
  } finally {
    // Do not erase control state or attempt a drop while an application remains.
    if (zoomOnly) await ensurePortFree(3100, "Zoom browser shutdown; inspect resources before retrying");
    if (existsSync(controlPath)) {
      removeBrowserControl(controlPath, record.name);
    }
    await discardRunDatabases(m, [record]);
  }
}

async function restartMessagingDatabase(m: LocalManifest) {
  const name = process.env.M2_BROWSER_DATABASE;
  if (process.env.M2_IDENTITY_E2E !== "1" || process.env.M2_BROWSER_GROUP !== "messaging" ||
    !m.containerId || !m.databases.some(row => row.name === name && row.kind === "test" && row.ready)) throw new Error("Owned disposable messaging restart context required");
  const previewRecord = m.databases.find(row => row.kind === "development" && row.ready);
  async function checkInteractive() {
    if (existsSync(resolve(".cache/m2-preview.json")) && (!previewRecord || !await previewIsInactive(m, previewRecord))) throw new Error("Interactive runtime is active or uncertain; restart refused");
  }
  await checkInteractive();
  for (const path of [".cache/m2-browser.json", ".cache/m2-preview-check.json"]) if (existsSync(resolve(path))) throw new Error("Stop the owned test application before database restart");
  for (const port of [3000, 3100, 3200, 3201]) await ensurePortFree(port, "Application restart check");
  await assertDatabaseIdentity(databaseUrl(m, name!, "runtime"), m, "runtime");
  const id = verifyResources(m);
  if (psql(m, "postgres", "SELECT count(*) FROM pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_backend_pid();").trim() !== "0") throw new Error("Database clients remain; restart refused");
  if (verifyResources(m) !== id) throw new Error("Database ownership changed before restart");
  await checkInteractive();
  execute("docker", ["stop", id]);
  await resumePreviewDatabase(m);
  for (const record of m.databases) await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
  console.log("Owned PostgreSQL restarted without changing retained databases, volume or binding");
}

function removeBrowserControl(path: string, name: string) {
  const control = JSON.parse(readFileSync(path, "utf8")) as { databaseName: string };
  if (path !== resolve(".cache/m2-browser.json") || control.databaseName !== name) throw new Error("Refusing another runner's control-file cleanup");
  unlinkSync(path);
}


function removePreviewControl(path: string, name: string, pid?: number) {
  if (![resolve(".cache/m2-preview.json"), resolve(".cache/m2-preview-check.json")].includes(path)) throw new Error("Invalid preview control path");
  const control = JSON.parse(readFileSync(path, "utf8")) as { databaseName: string; pid?: number };
  if (control.databaseName !== name || (pid !== undefined && control.pid !== pid)) throw new Error("Refusing another preview's control-file cleanup");
  unlinkSync(path);
}
async function previewPreflight(m?: LocalManifest) {
  if ([".cache/m2-preview-check.json", ".cache/m2-browser.json"].some(path => existsSync(resolve(path)))) throw new Error("An automated browser runner is active or needs inspection; stop it before restarting/building");
  if (existsSync(resolve(".cache/m2-preview.json"))) {
    const record = m?.databases.find(entry => entry.kind === "development" && entry.ready);
    if (!m || !record || !await recoverStalePreview(m, record)) throw new Error("A local interactive server (dev/preview) is active or needs inspection; open its existing URL or run npm run dev:stop before restarting/building");
    console.log("Removed verified stale interactive control file; development data retained");
  }
}
// db:resume, dev and preview start a stopped container and wait until its
// health check (compose.m1b.yaml: pg_isready every 2 s) reports healthy, so the
// run's own record check (registerRunRecords()) accepts it. A failed read is
// tried again within the wait; each read is limited to 5 s, as the pg_isready
// loop this replaced was.
const containerReadyWait = { timeoutMs: 30_000, pollMs: 500, sleep: (ms: number) => new Promise<void>(accept => setTimeout(accept, ms)), now: () => Date.now() };
const containerReadTimeoutMs = 5_000;
async function resumePreviewDatabase(m: LocalManifest) {
  const status = containerState(m).Status ?? "unknown";
  const started = status !== "running";
  if (started) {
    if (!m.containerId || !["exited", "created"].includes(status)) throw new Error("Owned database state needs inspection before starting the preview");
    await ensurePortFree(m.port);
    verifyResources(m);
    execute("docker", ["start", m.container]);
  }
  await waitUntilContainerReady(m.container, () => containerState(m, containerReadTimeoutMs), containerReadyWait);
  if (started) console.log("Restarted the verified owned PostgreSQL container; development data retained");
}
async function preview(m: LocalManifest, development = false) {
  verifyResources(m); await previewPreflight(m);
  const port = localPreviewPort(development ? "3000" : process.env.USP_LOCAL_PREVIEW_PORT); await ensurePortFree(port, "Local interactive server");
  const record = m.databases.find(record => record.kind === "development" && record.ready);
  if (!record) throw new Error("Ready owned development database required");
  await resumePreviewDatabase(m);
  await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
  // Lock only the review's test database, not the long-running server.
  await withRunLock(development ? "dev (migration review)" : "preview (migration review)", () => reviewMigration(m)); await migrate(m, record.name);
  if (!development) {
    const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { stdio: "inherit", windowsHide: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    if (build.error || build.status !== 0) throw new Error("Preview build failed; run npm run build for diagnostics");
  }
  const path = resolve(".cache/m2-preview.json");
  let pid: number | undefined;
  try {
    // Ctrl+C lets the server finish its own stop and remove its control file.
    const result = await runInteractiveServer(["tools/identity/preview-server.mts", ...(development ? ["dev"] : [])],
      { ...process.env, NODE_ENV: development ? "development" : "production", NEXT_TELEMETRY_DISABLED: "1" }, () => existsSync(path));
    pid = result.pid;
    // An interrupt like Ctrl+C during the migration review: 130, not a failure.
    if (result.interruptedBeforeReady) { console.error(interruptedBeforeReadyLine); process.exitCode = 130; return; }
    if (result.error || result.status !== 0) throw new Error("Local interactive server stopped unexpectedly; development data was retained");
  } finally { if (existsSync(path)) removePreviewControl(path, record.name, pid); }
}
async function previewCheck(m: LocalManifest, development = false) {
  verifyResources(m); await previewPreflight();
  const port = localPreviewPort(process.env.USP_LOCAL_PREVIEW_PORT ?? "3201"); await ensurePortFree(port, "Preview check");
  const record: DatabaseRecord = { name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false };
  registerRunRecords(m, [record]); const path = resolve(".cache/m2-preview-check.json");
  try {
    await createDatabase(m, record); await migrate(m, record.name);
    const result = await runChild(["tools/testing/run-playwright.mts", "test", "--config", "playwright.preview.config.ts"], { env: {
      ...process.env, USP_PREVIEW_TEST_DATABASE: record.name, USP_LOCAL_PREVIEW_PORT: String(port),
      USP_LOCAL_DEVELOPMENT_CHECK: development ? "1" : "0", NODE_ENV: development ? "development" : "production",
    } });
    if (result.error || result.status !== 0) throw new Error("Local preview browser checks failed");
    await stopIfInterrupted();
  } finally {
    if (existsSync(path)) removePreviewControl(path, record.name);
    await discardRunDatabases(m, [record]);
  }
}

// Deletes this whole setup on purpose, development data included. The order
// (every refusal before the first destructive step) is in setup-removal.ts.
async function cleanup(m: LocalManifest) {
  await removeLocalSetup({
    // A live run refuses, a stale lock is replaced; the lock goes with the operational files.
    takeRunLock: () => acquireRunLock(runLockPath, "cleanup"),
    registrationsPresent: () => registrationFiles.filter(path => existsSync(resolve(path))),
    localDirectory: { path: localDirectory, expected: resolve(".cache/m1b"), files: () => readdirSync(localDirectory) },
    verifyOwnedResources: () => { verifyResources(m); },
    records: m.databases,
    checkIdentity: record => assertDatabaseIdentity(databaseUrl(m, record.name, "migration"), m, "migration"),
    destroy: () => {
      execute("docker", ["stop", m.container]);
      execute("docker", ["rm", m.container]);
      execute("docker", ["volume", "rm", m.volume]);
      // Remove only known operational files beneath the checked project-local directory.
      removeOperationalFiles({ runLock: true });
    },
  });
  console.log(`Removed only owned container ${m.container} and volume ${m.volume}; Docker Desktop remains running`);
}

async function guardCheck(m: LocalManifest) {
  verifyResources(m);
  // Read-only regression: these synthetic names must never become mount targets.
  checkCompose(m, { ...process.env, M1B_OWNER: "synthetic-unowned-owner",
    M1B_CONTAINER: "synthetic-unowned-container", M1B_VOLUME: "synthetic-unowned-volume", M1B_PORT: "65432",
    m1b_volume: "synthetic-lowercase-override", COMPOSE_PROJECT_NAME: "synthetic-unowned-project",
    COMPOSE_FILE: "synthetic-unowned.yaml", COMPOSE_PROFILES: "synthetic-profile" });
  console.log("Read-only Compose config ignored inherited synthetic overrides and matched owned resources");
  const record: DatabaseRecord = {
    name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false,
  };
  registerRunRecords(m, [record]);
  const url = databaseUrl(m, record.name, "runtime");
  const restore = () => psql(m, record.name, `DELETE FROM __m1b.guard;
    INSERT INTO __m1b.guard (owner, database) VALUES (${sqlLiteral(m.owner)}, ${sqlLiteral(record.name)});`);
  const expectRejection = async () => {
    let rejected = false;
    try { await assertDatabaseIdentity(url, m, "runtime"); } catch { rejected = true; }
    if (!rejected) throw new Error("Identity guard accepted an invalid marker");
  };
  try {
    await createDatabase(m, record);
    psql(m, record.name, "UPDATE __m1b.guard SET owner = 'wrong';");
    await expectRejection();
    restore();
    psql(m, record.name, "DELETE FROM __m1b.guard;");
    await expectRejection();
    restore();
    await assertDatabaseIdentity(url, m, "runtime");
    const runtime = new Client(withSessionOptions({ connectionString: url, connectionTimeoutMillis: 5000 }));
    await runtime.connect();
    try {
      for (const sql of ["CREATE TABLE public.forbidden (id integer)", "UPDATE __m1b.guard SET owner = 'wrong'"]) {
        let denied = false;
        try { await runtime.query(sql); }
        catch (error) { denied = !!error && typeof error === "object" && "code" in error && error.code === "42501"; }
        if (!denied) throw new Error("Runtime role exceeded local permissions");
      }
    } finally { await runtime.end(); }
    console.log("Real database guards rejected mismatched/missing markers; runtime DDL and marker writes were denied");
  } finally {
    // Restore only this run's marker so exact, ownership-checked cleanup remains possible.
    if (record.ready) restore();
    await discardRunDatabases(m, [record]);
  }
  await cleanupGuardCheck(m);
}

function expectRefusal(label: string, reason: string | null) {
  if (!reason) throw new Error(`Cleanup guard check failed: ${label} was accepted`);
  console.log(`  refused: ${label} (${reason})`);
}

// Real-database checks for the leftover cleanup (P3-13). The development
// database is only read here; every database this creates is a new test record.
async function cleanupGuardCheck(m: LocalManifest) {
  verifyResources(m);
  const development = m.databases.find(d => d.kind === "development");
  if (!development) throw new Error("The development database record is missing");
  // 1. Each of the five checks refuses the real development database on its own.
  const before = readDatabaseFacts(m, development.name);
  if (!before.exists) throw new Error("The development database does not exist");
  console.log(`Development database ${development.name}: each check alone, on its real record and state:`);
  for (const [name, check] of Object.entries(developmentDatabaseChecks)) expectRefusal(name, check(m, development, before));
  let fullPath: string | null = null;
  try { await removeTestDatabase(m, development); } catch (error) { fullPath = error instanceof Error ? error.message : "refused"; }
  expectRefusal("the full removal path", fullPath);
  const after = readDatabaseFacts(m, development.name), stored = readManifest();
  if (JSON.stringify({ ...before, connections: 0 }) !== JSON.stringify({ ...after, connections: 0 }) ||
    !m.databases.includes(development) || !stored.databases.some(d => d.kind === "development" && d.name === development.name && d.ready)) {
    throw new Error("Cleanup guard check failed: the development database or its record changed");
  }
  console.log("Development database, marker, stamp, table count and manifest record unchanged");

  const newRecord = (): DatabaseRecord => ({ name: `usp_m1b_${m.owner}_test_${randomBytes(6).toString("hex")}`, kind: "test", ready: false });
  const exists = (name: string) => psql(m, "postgres", `SELECT 1 FROM pg_database WHERE datname = ${sqlLiteral(name)};`).trim() === "1";
  // Simulates a run killed part-way through createDatabase().
  const createBare = (record: DatabaseRecord, stamp: boolean) => psql(m, "postgres", `CREATE DATABASE ${identifier(record.name)} OWNER ${identifier(bootstrapRole)} TEMPLATE template0;${stamp ? `
    COMMENT ON DATABASE ${identifier(record.name)} IS ${sqlLiteral(disposableStamp)};` : ""}`);
  const records: DatabaseRecord[] = [];
  const register = () => { const record = newRecord(); records.push(record); registerRunRecords(m, [record]); return record; };
  try {
    // 2. A test database whose marker names the development database is refused.
    const tampered = register();
    await createDatabase(m, tampered);
    psql(m, tampered.name, `UPDATE __m1b.guard SET database = ${sqlLiteral(development.name)};`);
    const decision = decideCleanup(m, tampered, readDatabaseFacts(m, tampered.name));
    expectRefusal("a test database whose marker names the development database", decision.action === "refuse" ? decision.reason : null);
    let removal: string | null = null;
    try { await removeTestDatabase(m, tampered); } catch (error) { removal = error instanceof Error ? error.message : "refused"; }
    expectRefusal("removing that database", removal);
    if (!exists(tampered.name)) throw new Error("Cleanup guard check failed: the tampered database was dropped");
    psql(m, tampered.name, `UPDATE __m1b.guard SET database = ${sqlLiteral(tampered.name)};`);
    // 3. A record whose database was never created: only the record goes.
    const recordOnly = register();
    await removeTestDatabase(m, recordOnly);
    if (m.databases.includes(recordOnly) || readManifest().databases.some(d => d.name === recordOnly.name)) throw new Error("Cleanup guard check failed: record-only leftover kept");
    // 3b. A ready record whose database is already gone (a kill during the final
    // DROP): only its record goes; every other database and record is unchanged.
    // Dropped through removeTestDatabase(), the single drop path; then its ready
    // record is put back, as a kill after the DROP and before save(m) leaves it.
    const gone = register();
    await createDatabase(m, gone);
    await removeTestDatabase(m, gone);
    registerRunRecords(m, [gone]); // Its name left the manifest with the removal above.
    const databaseNames = () => psql(m, "postgres", "SELECT datname FROM pg_database ORDER BY datname;").trim();
    const othersBefore = { databases: databaseNames(), records: JSON.stringify(readManifest().databases.filter(d => d.name !== gone.name)) };
    if (!gone.ready || exists(gone.name)) throw new Error("Cleanup guard check failed: the gone ready record was not set up");
    await removeTestDatabase(m, gone);
    if (m.databases.includes(gone) || readManifest().databases.some(d => d.name === gone.name)) throw new Error("Cleanup guard check failed: the record of a gone ready database was kept");
    if (databaseNames() !== othersBefore.databases || JSON.stringify(readManifest().databases) !== othersBefore.records) {
      throw new Error("Cleanup guard check failed: forgetting a gone database's record changed another database or record");
    }
    // 4–5. Killed after CREATE DATABASE (with and without the stamp): empty, no marker, dropped.
    for (const stamp of [true, false]) {
      const bare = register(); createBare(bare, stamp);
      await removeTestDatabase(m, bare);
      if (exists(bare.name) || m.databases.includes(bare)) throw new Error("Cleanup guard check failed: empty leftover kept");
    }
    // 6. A database with a table but no marker is refused.
    const unmarked = register(); createBare(unmarked, true);
    psql(m, unmarked.name, "CREATE TABLE public.leftover (id integer);");
    let unmarkedRemoval: string | null = null;
    try { await removeTestDatabase(m, unmarked); } catch (error) { unmarkedRemoval = error instanceof Error ? error.message : "refused"; }
    expectRefusal("a database with tables but no marker", unmarkedRemoval);
    if (!exists(unmarked.name)) throw new Error("Cleanup guard check failed: the unmarked database was dropped");
    psql(m, unmarked.name, `CREATE SCHEMA __m1b;
      CREATE TABLE __m1b.guard (singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton), owner text NOT NULL, database text NOT NULL);
      INSERT INTO __m1b.guard (owner, database) VALUES (${sqlLiteral(m.owner)}, ${sqlLiteral(unmarked.name)});`);
    console.log("Leftover cleanup: record-only leftovers forgotten (never created, or ready and already dropped; nothing else changed); empty unmarked leftovers dropped; tampered and unmarked non-empty databases refused");
  } finally {
    await discardRunDatabases(m, records);
  }
}

// npm run db:clean-tests (list only) and db:clean-tests:remove: leftovers from a
// run that was force-killed. Every removal uses removeTestDatabase().
async function cleanTests(m: LocalManifest, remove: boolean) {
  verifyResources(m);
  // The remove command holds the lock itself (a stale one was replaced to take it).
  const lock = readRunLock(runLockPath);
  const nothing = nothingRemoved(remove && staleRunLockReplaced);
  const refusal = refuseLeftoverCleanup({
    runLock: remove ? { state: "own" } : lock.state === "free" ? lock : { ...lock, hint: liveLockHint(runLockPath, lock.lock) },
    registrations: registrationFiles.filter(path => existsSync(resolve(path))),
    windowsFeedQaManifest: !!m.feedQaWindowsSnapshot,
  });
  // Before anything is removed, including a stale browser registration.
  if (refusal) {
    const message = `Leftover cleanup refused: ${refusal}. ${nothing}`;
    if (remove) throw new Error(message);
    console.log(message);
    return;
  }
  // Reading a leftover's state needs the running container. With no test record
  // to inspect, a stopped container is fine: "No leftover …" still prints.
  const containerRefusal = m.databases.some(d => d.kind === "test") ? containerRunRefusal(containerState(m)) : null;
  if (containerRefusal) {
    const message = `Leftover cleanup refused: the project database container ${m.container} ${containerRefusal}. ${nothing}`;
    if (remove) throw new Error(message);
    console.log(message);
    return;
  }
  if (!remove && lock.state === "stale") console.log(`Stale run lock (${describeRunLock(lock.lock)}; that process no longer runs this tool). The next run or db:clean-tests:remove replaces it.`);
  // A browser run's test server left by a force-killed run: remove the file if
  // the server is gone; if it still runs, say exactly how to stop it.
  const browserControl = resolve(browserRegistrationFile);
  if (existsSync(browserControl)) {
    let control: unknown = null;
    try { control = JSON.parse(readFileSync(browserControl, "utf8")); } catch { /* judged malformed */ }
    const verdict = judgeBrowserRegistration(m, control, { exists: processExists, commandLine });
    if (verdict.state === "live") {
      const message = [
        `A leftover browser test server is still running: PID ${verdict.pid}, command: ${verdict.command}`,
        `Its run is gone. Stop it with: ${stopProcessCommand(verdict.pid)}`,
        `Then run this command again. ${nothing}`,
      ].join("\n");
      if (remove) throw new Error(message);
      console.log(message);
      return;
    }
    if (verdict.state === "refuse") {
      const message = `Leftover browser test registration (.cache/m2-browser.json) needs a person to look: ${verdict.reason}. ${nothing}`;
      if (remove) throw new Error(message);
      console.log(message);
      return;
    }
    if (remove) {
      removeBrowserControl(browserControl, (control as { databaseName: string }).databaseName);
      console.log("Removed a stale browser test registration (.cache/m2-browser.json); its server no longer runs");
    } else console.log("Would remove a stale browser test registration (.cache/m2-browser.json); its server no longer runs");
  }
  const development = m.databases.find(d => d.kind === "development");
  console.log(`Kept: development database ${development?.name} (never a cleanup target)`);
  const leftovers = m.databases.filter(d => d.kind === "test");
  if (!leftovers.length) { console.log("No leftover test databases or records."); return; }
  if (remove) {
    // Tracked like a run's own cleanup, so an interrupted removal never says no
    // cleanup ran. After a Ctrl+C it still finishes the list (each removal is one
    // DROP and one manifest write), then ends as interrupted: the closing line
    // says to check for leftovers, never that everything was removed.
    await interrupts.trackCleanup(async () => {
      const failed: string[] = [];
      for (const record of leftovers) {
        try { await removeTestDatabase(m, record); }
        catch (error) { failed.push(record.name); console.error(error instanceof Error ? error.message : "Test database cleanup failed"); }
      }
      if (failed.length) throw new Error(`Some leftovers were refused and kept: ${failed.join(", ")}`);
      await stopIfInterrupted();
    });
    return;
  }
  for (const record of leftovers) {
    const refusal = refuseRecord(m, record);
    const decision = refusal ? { action: "refuse" as const, reason: refusal } : decideCleanup(m, record, readDatabaseFacts(m, record.name));
    console.log(decision.action === "drop" ? `Would drop: ${record.name} (leftover test database)` :
      decision.action === "forget" ? `Would remove record: ${record.name} (${decision.reason})` :
      `Refused: ${record.name} (${decision.reason}); needs a person to look`);
  }
  console.log("Nothing was changed. Run npm run db:clean-tests:remove to remove the leftovers listed above.");
}

try {
  const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as { name: string };
  if (pkg.name !== "university-social-platform" || !existsSync(composeFile)) throw new Error("Run from this project root");
  const command = process.argv[2];
  if (process.argv.length !== 3) throw new Error("Use exactly one local database command");
  if (command === "preview" || command === "dev") {
    if (command === "dev" && process.env.NODE_ENV === "production") throw new Error("npm run dev requires a development shell; unset NODE_ENV=production. Use npm start for production.");
    localPreviewPort(command === "dev" ? "3000" : process.env.USP_LOCAL_PREVIEW_PORT);
    if (!existsSync(manifestPath)) { await previewPreflight(); await setup(); }
    await preview(readOrdinaryManifest(), command === "dev");
  }
  else if (command === "preview-stop" && !existsSync(resolve(".cache/m2-preview.json"))) {
    console.log("No registered local interactive server (dev/preview) found; no process was stopped. Development data retained.");
  }
  else if (command === "setup") await setup();
  else if (["feed-manual-empty", "feed-manual-seeded", "feed-manual-status", "feed-manual-stop"].includes(command)) await feedManualQa(command);
  else if (["feed-windows-setup", "feed-windows-empty", "feed-windows-seeded", "feed-windows-status", "feed-windows-stop", "feed-windows-cleanup"].includes(command)) await windowsFeedManualQa(command);
  else {
    const m = readOrdinaryManifest();
    const run = async () => {
      if (command === "migrate") {
        await reviewMigration(m);
        await migrate(m, m.databases.find((d) => d.kind === "development")!.name);
      }
      else if (command === "preview-stop") {
        verifyResources(m); const record = m.databases.find(record => record.kind === "development" && record.ready);
        if (!record) throw new Error("Owned development preview required");
        await stopPreview(m, record);
        console.log("Owned local interactive server stopped; development data retained");
      }
      else if (command === "preview-check" || command === "development-check") { await reviewMigration(m); await previewCheck(m, command === "development-check"); }
      else if (command === "review") await reviewMigration(m);
      else if (command === "feed-test") await feedTest(m);
      else if (command === "feed-browser") await identityBrowserGroup(m, "feed");
      else if (command === "test") {
        await reviewMigration(m);
        await test(m);
      }
      else if (command === "evidence-test") await evidenceTest(m);
      else if (command === "evidence-questions") await evidenceTest(m, "questions");
      else if (command === "evidence-evaluate") await evidenceTest(m, "quality");
      else if (command === "evidence-query-experiment") await evidenceTest(m, "query-preparation");
      else if (command === "evidence-query-holdout") await evidenceTest(m, "query-holdout");
      else if (command === "evidence-ranking") await evidenceTest(m, "ranking");
      else if (command === "evidence-ranking-security") await evidenceTest(m, "ranking-security");
      else if (command === "evidence-ranking-holdout") await evidenceTest(m, "ranking-holdout");
      else if (command === "evidence-comment-selection") await evidenceTest(m, "comment-selection");
      else if (command === "manual-qa") await manualQa(m, "start");
      else if (command === "manual-qa-status") await manualQa(m, "status");
      else if (command === "manual-qa-stop") await manualQa(m, "stop");
      else if (command === "identity-browser") { await reviewMigration(m); await identityBrowser(m); }
      // Replay the already-reviewed history only on the new focused browser target.
      else if (command === "zoom-browser") await identityBrowserGroup(m, "zoom");
      else if (command === "components-browser") await identityBrowserGroup(m, "components");
      else if (command === "shell-browser") await identityBrowserGroup(m, "shell");
      else if (command === "focus-browser") await identityBrowserGroup(m, "focus");
      else if (command === "messaging-browser") { await reviewMigration(m); await identityBrowserGroup(m, "messaging"); }
      else if (command === "messaging-restart-check") await restartMessagingDatabase(m);
      else if (command === "cleanup") await cleanup(m);
      else if (command === "guard-check") await guardCheck(m);
      else if (command === "status") {
        verifyResources(m);
        requireRunningContainer(m);
        // Every incomplete record at once, before the identity loop stops at the first.
        const incomplete = notReadyReport(m);
        if (incomplete) throw new Error(incomplete);
        for (const record of m.databases) await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
        console.log(`Owned local PostgreSQL: ${m.container}; port ${m.port}; databases: ${m.databases.map((d) => d.name).join(", ")}`);
      } else if (command === "resume") {
        verifyResources(m);
        await resumePreviewDatabase(m);
        const incomplete = notReadyReport(m);
        if (incomplete) throw new Error(incomplete);
        for (const record of m.databases) await assertDatabaseIdentity(databaseUrl(m, record.name, "runtime"), m, "runtime");
        console.log("Owned PostgreSQL resumed and database identities verified; no migrations or grants applied");
      }
      else if (command === "clean-tests") await cleanTests(m, false);
      else if (command === "clean-tests-remove") await cleanTests(m, true);
      else throw new Error("Unknown local database command");
    };
    await (lockedCommands.has(command) ? withRunLock(command, run) : run());
  }
} catch (error) {
  // An interrupted step reports itself as failed (its children were stopped);
  // say what happened instead, but "removed" only when that is known
  // (interrupts.ts → outcome()). Only this module's safe errors are reported;
  // provider errors are hidden at boundaries.
  const outcome = interrupts.outcome(error, interrupts.signal ? leftoverRunRecords() : []);
  console.error(outcome.message);
  process.exitCode = outcome.exitCode;
}
