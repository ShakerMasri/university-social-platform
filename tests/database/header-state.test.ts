import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { createLocalDatabase } from "../../src/server/database/client";
import { digest, newToken } from "../../src/server/identity/policy";
import { readHeaderState, withSavepoint } from "../../src/server/header-state";
import { contactPerson } from "../../src/server/messaging/service";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE;
if (!manifest.databases.some(row => row.name === name && row.kind === "test" && row.ready)) throw new Error("Owned disposable header target required");
// A client that reports every SQL statement it sends, to count the header's work.
const loggingClient = (connectionString: string) =>
  new PrismaClient({ adapter: new PrismaPg(withSessionOptions({ connectionString, max: 2 })), log: [{ emit: "event" as const, level: "query" as const }] });
let db: Awaited<ReturnType<typeof createLocalDatabase>>, logged: ReturnType<typeof loggingClient>, migration: Client;
const statements: string[] = [];
beforeAll(async () => {
  const runtime = databaseUrl(manifest, name!, "runtime"), url = databaseUrl(manifest, name!, "migration");
  db = await createLocalDatabase(runtime);
  await assertDatabaseIdentity(url, manifest, "migration");
  migration = new Client(withSessionOptions({ connectionString: url })); await migration.connect();
  logged = loggingClient(runtime);
  logged.$on("query", event => { statements.push(event.query); });
});
afterAll(async () => { await db?.$disconnect(); await logged?.$disconnect(); await migration?.end(); });

async function person(profile = true) {
  const id = randomUUID(), token = newToken();
  await migration.query('INSERT INTO "User" (id,email,"emailKey","emailVerifiedAt","updatedAt") VALUES ($1,$2,$2,now(),now())', [id, `${id}@university.test`]);
  if (profile) await db.profile.create({ data: { userId: id, displayName: "Header عضو" } });
  await db.session.create({ data: { userId: id, tokenDigest: digest(token), expiresAt: new Date(Date.now() + 86400000) } });
  const directoryId = (await db.profile.findUnique({ where: { userId: id }, select: { directoryId: true } }))?.directoryId;
  return { id, token, directoryId: directoryId! };
}

describe("header state in one transaction (Stage 5 checkpoint (b))", () => {
  it("reads the name, avatar seed and both counts with a fixed number of queries in one transaction", async () => {
    const reader = await person(), sender = await person();
    await contactPerson(db, sender.token, reader.directoryId, { requestId: randomUUID(), body: "Header count" });
    statements.length = 0;
    const header = await readHeaderState(logged as never, reader.token);
    expect(header).toMatchObject({ displayName: "Header عضو", notifications: { count: 0 }, messages: { count: 1 } });
    expect(JSON.stringify(header)).not.toContain(reader.id);
    // One transaction (the client logs COMMIT, not BEGIN) and 29 statements:
    // the session check before and after (7 each), the statement limit, the
    // name (2), two savepoints with their releases (4), the notification count
    // with its membership reads and lock (5), the messages count with its
    // 1.5-second limit (2) and
    // COMMIT (1). A
    // change here changes how much work every page does: update it knowingly.
    const commits = statements.filter(sql => /^COMMIT/i.test(sql.trim())).length;
    expect({ statements: statements.length, commits }).toEqual({ statements: 29, commits: 1 });
  });
  it("reads a profileless viewer without a messages count query", async () => {
    const viewer = await person(false);
    statements.length = 0;
    expect(await readHeaderState(logged as never, viewer.token)).toMatchObject({ displayName: null, messages: { count: 0 } });
    expect(statements.some(sql => sql.includes('"DirectConversation"'))).toBe(false);
  });
  it("throws 401 without a live session, reading nothing else", async () => {
    await expect(readHeaderState(db, newToken())).rejects.toMatchObject({ status: 401 });
  });
  it("returns the rest of the header when one count is slow, with that count missing", { timeout: 20_000 }, async () => {
    const reader = await person(), sender = await person(), community = randomUUID();
    await contactPerson(db, sender.token, reader.directoryId, { requestId: randomUUID(), body: "Still counted" });
    await migration.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility) VALUES ($1,$2,\'Slow header\',\'\',\'PUBLIC\')', [community, sender.id]);
    await migration.query('INSERT INTO "CommunityMembership" ("communityId","userId",status) VALUES ($1,$2,\'MEMBER\')', [community, reader.id]);
    // Hold the community lock the notification count waits for, past its 4-second limit.
    const blocker = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await blocker.connect();
    await blocker.query("BEGIN"); await blocker.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [community]);
    try {
      const started = Date.now();
      const header = await readHeaderState(db, reader.token);
      expect(header).toMatchObject({ displayName: "Header عضو", notifications: { count: null, failure: "failed" }, messages: { count: 1 } });
      expect(Date.now() - started).toBeGreaterThanOrEqual(3_900);
    } finally { await blocker.query("ROLLBACK"); await blocker.end(); }
  });
  it("keeps the transaction usable after a failed count inside its savepoint", async () => {
    const result = await db.$transaction(async tx => {
      const failed = await withSavepoint(tx, () => tx.$queryRawUnsafe("SELECT 1/0"));
      const [after] = await tx.$queryRaw<{ value: number }[]>`SELECT 2 AS value`;
      // Model queries keep working too, not only raw SQL.
      const users = await tx.user.count({ where: { id: randomUUID() } });
      return { failed: failed.ok, after: after.value, users };
    });
    expect(result).toEqual({ failed: false, after: 2, users: 0 });
  });
});
