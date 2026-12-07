import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { createLocalDatabase } from "../../src/server/database/client";
import { digest, newToken } from "../../src/server/identity/policy";
import { blockConversation, contactPerson, countUnreadConversations, decideConversation, listConversations, markConversationRead, readMessages, sendMessage } from "../../src/server/messaging/service";
import { messagePair } from "../../src/server/messaging/policy";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE, upgrade = process.env.M4_MESSAGING_UPGRADE_DATABASE;
for (const target of [name, upgrade]) if (!manifest.databases.some(row => row.name === target && row.kind === "test" && row.ready)) throw new Error("Owned disposable messaging targets required");
let db: Awaited<ReturnType<typeof createLocalDatabase>>, migration: Client;
beforeAll(async () => {
  db = await createLocalDatabase(databaseUrl(manifest, name!, "runtime"));
  const url = databaseUrl(manifest, name!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
  migration = new Client(withSessionOptions({ connectionString: url })); await migration.connect();
});
afterAll(async () => { await db?.$disconnect(); await migration?.end(); });
async function actor(profile = true) {
  const id = randomUUID(), token = newToken(), email = `${id}@university.test`;
  // Synthetic fixtures deliberately bypass live email, using only this checked
  // disposable target. All service calls below use restricted runtime credentials.
  await migration.query('INSERT INTO "User" (id,email,"emailKey","emailVerifiedAt","updatedAt") VALUES ($1,$2,$2,now(),now())', [id, email]);
  if (profile) await db.profile.create({ data: { userId: id, displayName: "Synthetic عضو" } });
  await db.session.create({ data: { userId: id, tokenDigest: digest(token), expiresAt: new Date(Date.now() + 86400000) } });
  const directoryId = (await db.profile.findUnique({ where: { userId: id }, select: { directoryId: true } }))?.directoryId;
  return { id, token, directoryId: directoryId! };
}
const input = (body = "Hello مرحبا 😀 <script>inert</script>") => ({ requestId: randomUUID(), body });
const deny = (result: Promise<unknown>, status: number) => expect(result).rejects.toMatchObject({ status });
async function pair() {
  const a = await actor(), b = await actor();
  const first = input(); const sent = await contactPerson(db, a.token, b.directoryId, first);
  return { a, b, first, ...sent };
}
async function secondSession(user: { id: string; token: string }) {
  const token = newToken();
  await db.session.create({ data: { userId: user.id, tokenDigest: digest(token), expiresAt: new Date(Date.now() + 86400000) } });
  return token;
}
async function pairBlocker(a: string, b: string) {
  const client = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await client.connect();
  await client.query("BEGIN"); const p = messagePair(a, b);
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))", [`direct-pair:${p.firstId}:${p.secondId}`]);
  return client;
}
async function waitForQueue(client: Client, count = 1) {
  const pid = (await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  for (let i = 0; i < 150; i++) {
    const result = await migration.query<{ count: number }>("SELECT count(*)::integer AS count FROM pg_stat_activity WHERE datname=current_database() AND $1::integer=ANY(pg_blocking_pids(pid))", [pid]);
    if (result.rows[0].count >= count) return;
    await new Promise(done => setTimeout(done, 10));
  }
  throw new Error("Expected real PostgreSQL lock queue");
}
function settled<T>(attempt: Promise<T>) { return attempt.then(value => ({ status: 200, value }), (error: unknown) => ({ status: (error as { status?: number }).status, value: null })); }

describe("M4 local direct messaging on PostgreSQL", () => {
  it("starts without shared membership, keeps one opposite-direction pair and requires explicit recipient acceptance", async () => {
    const a = await actor(), b = await actor(), outsider = await actor();
    const outcomes = await Promise.all([settled(contactPerson(db, a.token, b.directoryId, input("A"))), settled(contactPerson(db, b.token, a.directoryId, input("B")))]);
    expect(outcomes.map(row => row.status).sort()).toEqual([200, 403]);
    const canonical = messagePair(a.id, b.id);
    const rows = await db.directConversation.findMany({ where: canonical }); expect(rows).toHaveLength(1);
    const row = rows[0], initiator = row.initiatorId === a.id ? a : b, recipient = row.initiatorId === a.id ? b : a;
    expect(await db.communityMembership.count({ where: { userId: { in: [a.id, b.id] } } })).toBe(0);
    expect(await db.directMessage.count({ where: { conversationId: row.id } })).toBe(1);
    await deny(sendMessage(db, recipient.token, row.id, input()), 403);
    await deny(decideConversation(db, initiator.token, row.id, "accept"), 403);
    await Promise.all([readMessages(db, outsider.token, row.id), sendMessage(db, outsider.token, row.id, input()),
      decideConversation(db, outsider.token, row.id, "accept"), blockConversation(db, outsider.token, row.id, { blocked: true })].map(operation => deny(operation, 404)));
    expect((await listConversations(db, outsider.token)).items).toEqual([]);
    await decideConversation(db, recipient.token, row.id, "accept");
    await sendMessage(db, recipient.token, row.id, input("Explicitly accepted"));
    expect((await readMessages(db, initiator.token, row.id)).items).toHaveLength(2);
  });
  it("serializes concurrent fifth/sixth messages, reconciles identical retries and conflicts on changed text", async () => {
    const p = await pair();
    for (let i = 0; i < 3; i++) await sendMessage(db, p.a.token, p.conversationId, input());
    const otherToken = await secondSession(p.a), attempts = [input("Fifth A"), input("Fifth B")];
    const result = await Promise.all(attempts.map((body, i) => settled(sendMessage(db, i ? otherToken : p.a.token, p.conversationId, body))));
    expect(result.map(row => row.status).sort()).toEqual([200, 403]);
    const winner = result.findIndex(row => row.status === 200);
    expect(await sendMessage(db, p.a.token, p.conversationId, attempts[winner])).toEqual(result[winner].value);
    expect(await contactPerson(db, p.a.token, p.b.directoryId, p.first)).toMatchObject({ conversationId: p.conversationId, messageId: p.messageId, newer: [], more: false });
    await deny(sendMessage(db, p.a.token, p.conversationId, { ...attempts[winner], body: "Changed" }), 409);
    expect((await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } })).pendingMessages).toBe(5);
    expect(await db.directMessage.count({ where: { conversationId: p.conversationId } })).toBe(5);
  });
  it("reconciles concurrent first-message retries across independent sessions without duplicating the pair or pending slot", async () => {
    const a = await actor(), b = await actor(), anotherToken = await secondSession(a), body = input();
    const results = await Promise.all([contactPerson(db, a.token, b.directoryId, body), contactPerson(db, anotherToken, b.directoryId, body)]);
    expect(results[0]).toEqual(results[1]);
    expect(await db.directConversation.count({ where: messagePair(a.id, b.id) })).toBe(1);
    expect(await db.directMessage.count({ where: { conversationId: results[0].conversationId } })).toBe(1);
    expect((await db.directConversation.findUniqueOrThrow({ where: { id: results[0].conversationId } })).pendingMessages).toBe(1);
  });
  it("rejects recontact and retries, permits later original-recipient acceptance and keeps the same history", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "reject");
    await deny(contactPerson(db, p.a.token, p.b.directoryId, input()), 403);
    await deny(contactPerson(db, p.a.token, p.b.directoryId, p.first), 403);
    await deny(sendMessage(db, p.b.token, p.conversationId, input()), 403);
    expect((await readMessages(db, p.a.token, p.conversationId)).items[0].id).toBe(p.messageId);
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    await sendMessage(db, p.b.token, p.conversationId, input());
    expect((await listConversations(db, p.a.token)).items[0]).toMatchObject({ id: p.conversationId, state: "ACCEPTED", initiatedByMe: true,
      peer: { directoryId: p.b.directoryId, displayName: "Synthetic عضو" }, canSend: true, canAccept: false, canReject: false });
  });
  it("blocks both send directions and retries, removes only one's own block and allows blocked rejection/history", async () => {
    const p = await pair();
    await blockConversation(db, p.a.token, p.conversationId, { blocked: true });
    await blockConversation(db, p.b.token, p.conversationId, { blocked: true });
    await deny(contactPerson(db, p.a.token, p.b.directoryId, p.first), 403);
    await deny(decideConversation(db, p.b.token, p.conversationId, "accept"), 403);
    await decideConversation(db, p.b.token, p.conversationId, "reject");
    expect((await readMessages(db, p.b.token, p.conversationId)).items).toHaveLength(1);
    await blockConversation(db, p.a.token, p.conversationId, { blocked: false });
    await deny(decideConversation(db, p.b.token, p.conversationId, "accept"), 403);
    expect((await readMessages(db, p.a.token, p.conversationId)).blockedByMe).toBe(false);
    expect((await readMessages(db, p.b.token, p.conversationId)).blockedByMe).toBe(true);
    await blockConversation(db, p.b.token, p.conversationId, { blocked: false });
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    await blockConversation(db, p.a.token, p.conversationId, { blocked: true });
    for (const user of [p.a, p.b]) await deny(sendMessage(db, user.token, p.conversationId, input()), 403);
    await blockConversation(db, p.a.token, p.conversationId, { blocked: false });
    expect(await db.directMessage.count({ where: { conversationId: p.conversationId } })).toBe(1); // No silent resend.
    await sendMessage(db, p.b.token, p.conversationId, input());
  });
  it("denies self, missing/unverified/unsaved targets and revoked/profileless callers without exposing identity fields", async () => {
    const a = await actor(), b = await actor(), unsaved = await actor(false);
    for (const id of [a.directoryId, randomUUID(), unsaved.id]) await deny(contactPerson(db, a.token, id, input()), 404);
    await deny(contactPerson(db, unsaved.token, a.directoryId, input()), 403);
    await migration.query('UPDATE "User" SET "emailVerifiedAt"=NULL WHERE id=$1', [b.id]);
    await deny(contactPerson(db, a.token, b.directoryId, input()), 404);
    await deny(contactPerson(db, b.token, a.directoryId, input()), 401);
    await db.session.updateMany({ where: { userId: a.id }, data: { revokedAt: new Date() } });
    await deny(contactPerson(db, a.token, b.directoryId, input()), 401);
    await deny(listConversations(db, newToken()), 401);
    expect(await db.directConversation.count({ where: { OR: [{ firstId: a.id }, { secondId: a.id }] } })).toBe(0);
  });
  it("rechecks peer verification and profile on retries/acceptance while retaining readable history", async () => {
    const p = await pair();
    await migration.query('UPDATE "User" SET "emailVerifiedAt"=NULL WHERE id=$1', [p.b.id]);
    await deny(contactPerson(db, p.a.token, p.b.directoryId, p.first), 404);
    const history = await readMessages(db, p.a.token, p.conversationId);
    expect(history.items).toHaveLength(1); expect(history.peer).toBeNull(); expect(history.canSend).toBe(false);
    expect(history.scope).toBe(p.a.directoryId);
    const listed = (await listConversations(db, p.a.token)).items[0];
    expect(listed.peer).toBeNull(); expect(listed.canSend).toBe(false);
    expect(JSON.stringify(listed)).not.toContain(p.b.id);
    await migration.query('UPDATE "User" SET "emailVerifiedAt"=now() WHERE id=$1', [p.b.id]);
    await migration.query('DELETE FROM "Profile" WHERE "userId"=$1', [p.a.id]);
    await deny(decideConversation(db, p.b.token, p.conversationId, "accept"), 404);
    const missingProfile = await readMessages(db, p.b.token, p.conversationId);
    expect(missingProfile.items).toHaveLength(1); expect(missingProfile.peer).toBeNull(); expect(missingProfile.canAccept).toBe(false);
  });
  it("opens the newest bilingual batch and pages backward without exposing email/account IDs", async () => {
    const p = await pair(), other = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    for (let i = 0; i < 20; i++) await sendMessage(db, p.a.token, p.conversationId, input(i === 0 ? "😀".repeat(4000) : `Message ${i} رسالة`));
    const first = await readMessages(db, p.b.token, p.conversationId); expect(first.items).toHaveLength(20); expect(first.next).toBeTruthy();
    const second = await readMessages(db, p.b.token, p.conversationId, first.next); expect(second.items).toHaveLength(1); expect(second.next).toBeNull();
    expect(new Set([...first.items, ...second.items].map(row => row.id)).size).toBe(21);
    expect(first.items.at(-1)!.body).toBe("Message 19 رسالة");
    expect(second.items[0]).toMatchObject({ id: p.messageId, body: p.first.body, mine: false });
    expect(first.next).toBe(first.items[0].id);
    expect(Object.keys(first.items[0]).sort()).toEqual(["body", "createdAt", "id", "mine"]);
    await deny(readMessages(db, p.b.token, p.conversationId, other.messageId), 404);
    await deny(listConversations(db, p.b.token, `${other.conversationId}.${Date.now()}`), 404);
    await expect(listConversations(db, p.b.token, other.conversationId)).rejects.toThrow("Invalid conversation cursor");
    const connection = await createLocalDatabase(databaseUrl(manifest, name!, "runtime"));
    try { expect((await readMessages(connection, p.b.token, p.conversationId)).items).toEqual(first.items); }
    finally { await connection.$disconnect(); }
  });
  it("traverses tied message timestamps backward without duplicates or omissions", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    for (let i = 0; i < 20; i++) await sendMessage(db, p.a.token, p.conversationId, input(`Tied ${i}`));
    await migration.query('UPDATE "DirectMessage" SET "createdAt"=\'2026-01-01T00:00:00Z\' WHERE "conversationId"=$1', [p.conversationId]);
    const expected = await db.directMessage.findMany({ where: { conversationId: p.conversationId }, orderBy: { id: "asc" }, select: { id: true } });
    const latest = await readMessages(db, p.b.token, p.conversationId);
    const older = await readMessages(db, p.b.token, p.conversationId, latest.next);
    expect(latest.items.map(row => row.id)).toEqual(expected.slice(1).map(row => row.id));
    expect([...older.items, ...latest.items].map(row => row.id)).toEqual(expected.map(row => row.id));
    expect(older.next).toBeNull();
  });
  it("bounds conversation pages to 20 and scopes their anchors to the current participant", async () => {
    const owner = await actor(), ids: string[] = [];
    for (let i = 0; i < 21; i++) {
      const recipient = await actor();
      ids.push((await contactPerson(db, owner.token, recipient.directoryId, input())).conversationId);
    }
    const first = await listConversations(db, owner.token); expect(first.items).toHaveLength(20); expect(first.next).toBeTruthy();
    const second = await listConversations(db, owner.token, first.next); expect(second.items).toHaveLength(1); expect(second.next).toBeNull();
    // Newest activity first (each contact is a newer database time; ties by id).
    const expected = (await migration.query<{ id: string }>('SELECT id FROM "DirectConversation" WHERE "firstId"=$1 OR "secondId"=$1 ORDER BY "lastMessageAt" DESC, id DESC', [owner.id])).rows.map(row => row.id);
    expect([...first.items, ...second.items].map(row => row.id)).toEqual(expected); expect([...expected].sort()).toEqual(ids.sort());
    const outsider = await actor(); await deny(listConversations(db, outsider.token, first.next), 404);
  });
  it("keeps independently durable contact/send/read/decision/block budgets, including rejected attempts", async () => {
    const p = await pair();
    for (let i = 0; i < 30; i++) await deny(readMessages(db, p.a.token, randomUUID()), 404);
    await deny(readMessages(db, p.a.token, p.conversationId), 429);
    for (let i = 0; i < 29; i++) await deny(contactPerson(db, p.a.token, randomUUID(), input()), 404);
    await deny(contactPerson(db, p.a.token, p.b.directoryId, input()), 429);
    await deny(sendMessage(db, p.a.token, p.conversationId, input()), 429);
    for (let i = 0; i < 30; i++) await blockConversation(db, p.b.token, p.conversationId, { blocked: true });
    await deny(blockConversation(db, p.b.token, p.conversationId, { blocked: false }), 429);
    for (let i = 0; i < 30; i++) await decideConversation(db, p.b.token, p.conversationId, "reject");
    await deny(decideConversation(db, p.b.token, p.conversationId, "accept"), 429);
    for (const [actorId, budget] of [[p.a.id, "read"], [p.a.id, "contact"], [p.a.id, "send"], [p.b.id, "block"], [p.b.id, "decision"]]) {
      expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m4-message-${budget}:${actorId}`) } })).hits).toBe(30);
    }
    await migration.query('UPDATE "IdentityRateLimit" SET "startedAt"=now()-interval \'16 minutes\' WHERE "keyDigest"=$1', [digest(`m4-message-read:${p.a.id}`)]);
    expect((await readMessages(db, p.a.token, p.conversationId)).items).toHaveLength(1);
  });

  for (const operation of ["block", "reject", "accept"] as const) it(`orders queued ${operation} before the next send on the same pair`, async () => {
    const p = await pair(), lock = await pairBlocker(p.a.id, p.b.id);
    const decision = settled<unknown>(operation === "block" ? blockConversation(db, p.b.token, p.conversationId, { blocked: true }) : decideConversation(db, p.b.token, p.conversationId, operation));
    let sending: ReturnType<typeof settled<Awaited<ReturnType<typeof sendMessage>>>> | undefined;
    try {
      await waitForQueue(lock);
      sending = settled(sendMessage(db, operation === "accept" ? await secondSession(p.b) : p.a.token, p.conversationId, input()));
      await waitForQueue(lock, 2); await lock.query("COMMIT");
      expect((await decision).status).toBe(200);
      expect((await sending).status).toBe(operation === "accept" ? 200 : 403);
    } finally { await lock.query("ROLLBACK"); await lock.end(); await decision; await sending; }
  });
  it("orders a queued send before a later block without erasing that message", async () => {
    const p = await pair(), lock = await pairBlocker(p.a.id, p.b.id);
    const sending = settled(sendMessage(db, p.a.token, p.conversationId, input()));
    let blocking: ReturnType<typeof settled<Awaited<ReturnType<typeof blockConversation>>>> | undefined;
    try {
      await waitForQueue(lock); blocking = settled(blockConversation(db, p.b.token, p.conversationId, { blocked: true }));
      await waitForQueue(lock, 2); await lock.query("COMMIT");
      expect((await sending).status).toBe(200); expect((await blocking).status).toBe(200);
      expect((await readMessages(db, p.b.token, p.conversationId)).items).toHaveLength(2);
    } finally { await lock.query("ROLLBACK"); await lock.end(); await sending; await blocking; }
  });
  it("rolls back first request/message when a live actor expires in a real pair-lock wait", async () => {
    const a = await actor(), b = await actor(), lock = await pairBlocker(a.id, b.id);
    await migration.query('UPDATE "Session" SET "expiresAt"=clock_timestamp()+interval \'1 second\' WHERE "tokenDigest"=$1', [digest(a.token)]);
    const attempt = settled(contactPerson(db, a.token, b.directoryId, input()));
    try {
      await waitForQueue(lock);
      for (let i = 0; i < 150; i++) {
        if ((await migration.query<{ expired: boolean }>('SELECT "expiresAt"<=clock_timestamp() AS expired FROM "Session" WHERE "tokenDigest"=$1', [digest(a.token)])).rows[0].expired) break;
        await new Promise(done => setTimeout(done, 10));
      }
      await lock.query("COMMIT"); expect((await attempt).status).toBe(401);
      expect(await db.directConversation.count({ where: messagePair(a.id, b.id) })).toBe(0);
      expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m4-message-send:${a.id}`) } })).hits).toBe(1);
    } finally { await lock.query("ROLLBACK"); await lock.end(); await attempt; }
  });
  for (const operation of ["send", "accept", "block", "read", "mark"] as const) it(`denies queued ${operation} after actor expiry and preserves prior correspondence`, async () => {
    const p = await pair(), user = operation === "send" || operation === "read" ? p.a : p.b;
    const lock = await pairBlocker(p.a.id, p.b.id);
    await migration.query('UPDATE "Session" SET "expiresAt"=clock_timestamp()+interval \'1 second\' WHERE "tokenDigest"=$1', [digest(user.token)]);
    const before = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    const attempt = settled<unknown>(operation === "send" ? sendMessage(db, user.token, p.conversationId, input())
      : operation === "accept" ? decideConversation(db, user.token, p.conversationId, "accept")
      : operation === "block" ? blockConversation(db, user.token, p.conversationId, { blocked: true })
      : operation === "mark" ? markConversationRead(db, user.token, p.conversationId, { upTo: p.messageId })
      : readMessages(db, user.token, p.conversationId));
    try {
      await waitForQueue(lock);
      for (let i = 0; i < 150; i++) {
        if ((await migration.query<{ expired: boolean }>('SELECT "expiresAt"<=clock_timestamp() AS expired FROM "Session" WHERE "tokenDigest"=$1', [digest(user.token)])).rows[0].expired) break;
        await new Promise(done => setTimeout(done, 10));
      }
      await lock.query("COMMIT"); expect((await attempt).status).toBe(401);
      expect(await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } })).toEqual(before);
      expect(await db.directMessage.count({ where: { conversationId: p.conversationId } })).toBe(1);
    } finally { await lock.query("ROLLBACK"); await lock.end(); await attempt; }
  });
  it("denies a target losing verification during an actual account-lock wait", async () => {
    const a = await actor(), b = await actor();
    const lock = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await lock.connect();
    await lock.query("BEGIN"); await lock.query('SELECT id FROM "User" WHERE id=$1 FOR UPDATE', [b.id]);
    const attempt = settled(contactPerson(db, a.token, b.directoryId, input()));
    try {
      await waitForQueue(lock); await lock.query('UPDATE "User" SET "emailVerifiedAt"=NULL WHERE id=$1', [b.id]);
      await lock.query("COMMIT"); expect((await attempt).status).toBe(404);
      expect(await db.directConversation.count({ where: messagePair(a.id, b.id) })).toBe(0);
    } finally { await lock.query("ROLLBACK"); await lock.end(); await attempt; }
  });
  it("rolls back conversation creation on an actual message-insert failure and safely retries", async () => {
    const a = await actor(), b = await actor(), body = input();
    await migration.query('CREATE FUNCTION messaging_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION \'synthetic insert failure\'; END $$; CREATE TRIGGER messaging_test_failure BEFORE INSERT ON "DirectMessage" FOR EACH ROW EXECUTE FUNCTION messaging_test_failure()');
    try {
      await expect(contactPerson(db, a.token, b.directoryId, body)).rejects.toThrow();
      expect(await db.directConversation.count({ where: messagePair(a.id, b.id) })).toBe(0);
    } finally { await migration.query('DROP TRIGGER messaging_test_failure ON "DirectMessage"; DROP FUNCTION messaging_test_failure()'); }
    const sent = await contactPerson(db, a.token, b.directoryId, body);
    expect((await readMessages(db, b.token, sent.conversationId)).items).toHaveLength(1);
    expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m4-message-send:${a.id}`) } })).hits).toBe(2);
  });
  it("enforces canonical uniqueness, restrictive history FKs, text bounds and narrow runtime grants", async () => {
    const p = await pair(), row = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    await expect(db.directConversation.create({ data: { firstId: row.secondId, secondId: row.firstId, initiatorId: p.a.id, pendingMessages: 1, lastMessageAt: new Date() } })).rejects.toThrow();
    await expect(db.directConversation.create({ data: { firstId: row.firstId, secondId: row.secondId, initiatorId: p.a.id, pendingMessages: 1, lastMessageAt: new Date() } })).rejects.toThrow();
    await expect(db.directMessage.create({ data: { conversationId: p.conversationId, senderId: p.a.id, submissionKey: digest(newToken()), body: " " } })).rejects.toThrow();
    await expect(db.directMessage.create({ data: { conversationId: p.conversationId, senderId: p.a.id, submissionKey: digest(newToken()), body: "a".repeat(4001) } })).rejects.toThrow();
    for (const sql of ['DELETE FROM "DirectMessage"', 'UPDATE "DirectMessage" SET body=\'changed\'', 'DELETE FROM "DirectConversation"', 'UPDATE "DirectConversation" SET "initiatorId"=$1', 'UPDATE "DirectConversation" SET "createdAt"=now()', 'UPDATE "DirectMessage" SET "createdAt"=now()']) await expect(db.$executeRawUnsafe(sql, ...(sql.includes("$1") ? [p.b.id] : []))).rejects.toThrow();
    await expect(migration.query('DELETE FROM "DirectConversation" WHERE id=$1', [p.conversationId])).rejects.toMatchObject({ code: "23001" });
    await expect(migration.query('DELETE FROM "User" WHERE id=$1', [p.a.id])).rejects.toMatchObject({ code: "23001" });
  });
  it("adds messaging to populated pre-messaging history without changing profiles or community attribution", async () => {
    const url = databaseUrl(manifest, upgrade!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
    const client = new Client(withSessionOptions({ connectionString: url })); await client.connect();
    try {
      const version = "20261107000000_m4_messaging";
      for (const file of readdirSync("prisma/migrations").filter(file => /^\d/.test(file) && file < version).sort()) await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      const user = randomUUID(), community = randomUUID();
      await client.query('INSERT INTO "User" (id,email,"emailKey","updatedAt") VALUES ($1,\'old@university.test\',\'old@university.test\',now())', [user]);
      await client.query('INSERT INTO "Profile" ("userId","displayName","directoryVisible","updatedAt") VALUES ($1,\'Preserved اسم\',true,now())', [user]);
      await client.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility) VALUES ($1,$2,\'Existing\',\'History\',\'PRIVATE\')', [community, user]);
      await client.query('INSERT INTO "CommunityMembership" ("communityId","userId",status) VALUES ($1,$2,\'MEMBER\')', [community, user]);
      const snapshot = async () => (await client.query('SELECT (SELECT jsonb_agg(u) FROM "User" u) AS users, (SELECT jsonb_agg(p) FROM "Profile" p) AS profiles, (SELECT jsonb_agg(c) FROM "Community" c) AS communities, (SELECT jsonb_agg(m) FROM "CommunityMembership" m) AS memberships')).rows;
      const before = await snapshot(); await client.query(readFileSync(`prisma/migrations/${version}/migration.sql`, "utf8"));
      expect(await snapshot()).toEqual(before);
      expect((await client.query('SELECT count(*)::integer AS count FROM "DirectMessage"')).rows[0].count).toBe(0);
      // Stage 5 read markers: existing conversations start read up to their
      // newest message (no surprise badges); one without messages uses its own time.
      const peer = randomUUID(), talked = randomUUID(), silent = randomUUID(), pairIds = messagePair(user, peer);
      for (const [id, email] of [[peer, "peer@university.test"], [silent, "third@university.test"]]) {
        await client.query('INSERT INTO "User" (id,email,"emailKey","updatedAt") VALUES ($1,$2,$2,now())', [id, email]);
      }
      const silentPair = messagePair(user, silent), silentId = randomUUID();
      for (const [id, ids, pending, at] of [[talked, pairIds, 2, "2026-01-01T00:00:00Z"], [silentId, silentPair, 1, "2026-01-02T00:00:00Z"]] as const) {
        await client.query('INSERT INTO "DirectConversation" (id,"firstId","secondId","initiatorId","pendingMessages","createdAt") VALUES ($1,$2,$3,$4,$5,$6)',
          [id, ids.firstId, ids.secondId, user, pending, at]);
      }
      for (const [at, sender] of [["2026-01-01T00:00:01Z", user], ["2026-01-01T00:00:05Z", peer]]) {
        await client.query('INSERT INTO "DirectMessage" (id,"conversationId","senderId","submissionKey",body,"createdAt") VALUES ($1,$2,$3,$4,$5,$6)',
          [randomUUID(), talked, sender, digest(randomUUID()), "Kept", at]);
      }
      const markersVersion = "20261202000000_m6_message_read_markers";
      for (const file of readdirSync("prisma/migrations").filter(file => /^\d/.test(file) && file > version && file <= markersVersion).sort()) {
        await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      }
      const rows = (await client.query<{ id: string; lastMessageAt: Date; firstReadAt: Date; secondReadAt: Date }>('SELECT id,"lastMessageAt","firstReadAt","secondReadAt" FROM "DirectConversation"')).rows;
      const byId = new Map(rows.map(row => [row.id, row]));
      for (const [id, at] of [[talked, "2026-01-01T00:00:05.000Z"], [silentId, "2026-01-02T00:00:00.000Z"]]) {
        const row = byId.get(id)!;
        expect([row.lastMessageAt, row.firstReadAt, row.secondReadAt].map(value => value.toISOString())).toEqual([at, at, at]);
      }
      expect((await client.query('SELECT count(*)::integer AS count FROM "DirectMessage"')).rows[0].count).toBe(2);
    } finally { await client.end(); }
  });
});

describe("Stage 5 read markers, unread count and inbox order (plan C6)", () => {
  type MarkerRow = { firstId: string; lastMessageAt: Date; firstReadAt: Date | null; secondReadAt: Date | null };
  const markers = async (id: string) => (await migration.query<MarkerRow>('SELECT "firstId","lastMessageAt","firstReadAt","secondReadAt" FROM "DirectConversation" WHERE id=$1', [id])).rows[0];
  const readTime = (row: MarkerRow, userId: string) => row.firstId === userId ? row.firstReadAt : row.secondReadAt;
  const messageTime = async (id: string) => (await migration.query<{ createdAt: Date }>('SELECT "createdAt" FROM "DirectMessage" WHERE id=$1', [id])).rows[0].createdAt;
  const listedUnread = async (token: string) => (await listConversations(db, token)).items.map(item => item.unread);

  it("stamps lastMessageAt and the sender's own read time with the message's database time", async () => {
    const p = await pair(), first = await markers(p.conversationId), firstTime = await messageTime(p.messageId);
    expect(first.lastMessageAt).toEqual(firstTime);
    expect(readTime(first, p.a.id)).toEqual(firstTime); expect(readTime(first, p.b.id)).toBeNull();
    const second = await sendMessage(db, p.a.token, p.conversationId, input("Second"));
    const after = await markers(p.conversationId), secondTime = await messageTime(second.messageId);
    expect(after.lastMessageAt).toEqual(secondTime); expect(readTime(after, p.a.id)).toEqual(secondTime); expect(readTime(after, p.b.id)).toBeNull();
  });
  it("counts an incoming request as unread until opened, never the sender's own messages", async () => {
    const p = await pair();
    expect(await countUnreadConversations(db, p.a.token)).toBe(0); expect(await listedUnread(p.a.token)).toEqual([false]);
    expect(await countUnreadConversations(db, p.b.token)).toBe(1); expect(await listedUnread(p.b.token)).toEqual([true]);
    expect((await listConversations(db, p.b.token)).unread).toBe(1);
    expect(await markConversationRead(db, p.b.token, p.conversationId, { upTo: p.messageId })).toEqual({ unread: 0 });
    expect(await listedUnread(p.b.token)).toEqual([false]);
    expect((await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } })).state).toBe("PENDING");
  });
  it("keeps my reply read for me and makes it unread for the other person, who never sees my read state", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    await markConversationRead(db, p.b.token, p.conversationId, { upTo: p.messageId });
    await sendMessage(db, p.b.token, p.conversationId, input("Reply ردّ"));
    expect(await countUnreadConversations(db, p.b.token)).toBe(0); expect(await listedUnread(p.b.token)).toEqual([false]);
    expect(await countUnreadConversations(db, p.a.token)).toBe(1); expect(await listedUnread(p.a.token)).toEqual([true]);
    for (const response of [await listConversations(db, p.a.token), await readMessages(db, p.a.token, p.conversationId),
      await listConversations(db, p.b.token), await readMessages(db, p.b.token, p.conversationId)]) {
      expect(JSON.stringify(response)).not.toMatch(/readAt|ReadAt|lastMessageAt/);
    }
  });
  it("marks only up to a message of this conversation; foreign, unknown, outsider, signed-out, profileless and forged calls change nothing", async () => {
    const p = await pair(), q = await pair(), outsider = await actor(), profileless = await actor(false);
    const before = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    await deny(markConversationRead(db, p.b.token, p.conversationId, { upTo: q.messageId }), 404);
    await deny(markConversationRead(db, p.b.token, p.conversationId, { upTo: randomUUID() }), 404);
    await deny(markConversationRead(db, p.b.token, randomUUID(), { upTo: p.messageId }), 404);
    await deny(markConversationRead(db, outsider.token, p.conversationId, { upTo: p.messageId }), 404);
    await deny(markConversationRead(db, q.b.token, p.conversationId, { upTo: p.messageId }), 404);
    await deny(markConversationRead(db, newToken(), p.conversationId, { upTo: p.messageId }), 401);
    await deny(markConversationRead(db, profileless.token, p.conversationId, { upTo: p.messageId }), 403);
    for (const forged of [{ upTo: p.messageId, readAt: new Date().toISOString() }, { upTo: p.messageId, userId: p.a.id }, {}]) {
      await expect(markConversationRead(db, p.b.token, p.conversationId, forged)).rejects.toThrow();
    }
    expect(await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } })).toEqual(before);
    expect(await countUnreadConversations(db, p.b.token)).toBe(1);
  });
  it("never moves a read time backwards under concurrent or out-of-order marks, and changes nothing else", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    const ids = [p.messageId];
    for (let i = 0; i < 3; i++) ids.push((await sendMessage(db, p.a.token, p.conversationId, input(`Message ${i}`))).messageId);
    const before = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    const other = await secondSession(p.b);
    const outcomes = await Promise.all([ids[3], ids[0], ids[1], ids[3], ids[2]].map((upTo, index) =>
      settled(markConversationRead(db, index % 2 ? other : p.b.token, p.conversationId, { upTo }))));
    expect(outcomes.map(row => row.status)).toEqual([200, 200, 200, 200, 200]);
    const newest = await messageTime(ids[3]);
    expect(readTime(await markers(p.conversationId), p.b.id)).toEqual(newest);
    await markConversationRead(db, p.b.token, p.conversationId, { upTo: ids[0] });
    const after = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    const own = before.firstId === p.b.id ? "firstReadAt" : "secondReadAt";
    expect(after).toEqual({ ...before, [own]: newest });
    expect(await db.directMessage.count({ where: { conversationId: p.conversationId } })).toBe(4);
  });
  it("leaves out rejected conversations and a block by either person for both people, and counts unavailable peers", async () => {
    const p = await pair();
    await blockConversation(db, p.a.token, p.conversationId, { blocked: true });
    expect(await countUnreadConversations(db, p.b.token)).toBe(0); expect(await listedUnread(p.b.token)).toEqual([false]);
    await blockConversation(db, p.a.token, p.conversationId, { blocked: false });
    expect(await countUnreadConversations(db, p.b.token)).toBe(1);
    await blockConversation(db, p.b.token, p.conversationId, { blocked: true });
    expect(await countUnreadConversations(db, p.b.token)).toBe(0); expect(await countUnreadConversations(db, p.a.token)).toBe(0);
    expect((await readMessages(db, p.b.token, p.conversationId)).items).toHaveLength(1);
    await blockConversation(db, p.b.token, p.conversationId, { blocked: false });
    await decideConversation(db, p.b.token, p.conversationId, "reject");
    expect(await countUnreadConversations(db, p.b.token)).toBe(0); expect(await listedUnread(p.b.token)).toEqual([false]);
    const q = await pair();
    await migration.query('UPDATE "User" SET "emailVerifiedAt"=NULL WHERE id=$1', [q.a.id]);
    expect(await countUnreadConversations(db, q.b.token)).toBe(1);
    const listed = (await listConversations(db, q.b.token)).items[0];
    expect(listed).toMatchObject({ id: q.conversationId, peer: null, unread: true });
  });
  it("lists newest activity first, pages by (lastMessageAt, id) without repeats after new activity, and counts exactly the dotted rows", async () => {
    const owner = await actor(), ids: string[] = [];
    for (let i = 0; i < 21; i++) {
      const peer = await actor();
      ids.push((await contactPerson(db, peer.token, owner.directoryId, input())).conversationId);
      if (i % 3 === 0) await markConversationRead(db, owner.token, ids[i], { upTo: (await readMessages(db, peer.token, ids[i])).items[0].id });
    }
    const expected = (await migration.query<{ id: string }>('SELECT id FROM "DirectConversation" WHERE $1 IN ("firstId","secondId") ORDER BY "lastMessageAt" DESC, id DESC', [owner.id])).rows.map(row => row.id);
    const first = await listConversations(db, owner.token);
    expect(first.items.map(row => row.id)).toEqual(expected.slice(0, 20)); expect(first.next).toBeTruthy();
    // A row on the first page gets a new message: it moves to the top, and the
    // next page still continues after the old cursor, with no repeat.
    const moved = first.items[19].id, sender = await migration.query<{ initiatorId: string }>('SELECT "initiatorId" FROM "DirectConversation" WHERE id=$1', [moved]);
    const senderToken = newToken();
    await db.session.create({ data: { userId: sender.rows[0].initiatorId, tokenDigest: digest(senderToken), expiresAt: new Date(Date.now() + 86400000) } });
    await sendMessage(db, senderToken, moved, input("Moves this conversation up"));
    const second = await listConversations(db, owner.token, first.next);
    expect(second.items.map(row => row.id)).toEqual([expected[20]]); expect(second.next).toBeNull();
    const again = await listConversations(db, owner.token);
    expect(again.items[0].id).toBe(moved);
    const dotted = [...again.items, ...(await listConversations(db, owner.token, again.next)).items].filter(row => row.unread).length;
    expect(dotted).toBe(await countUnreadConversations(db, owner.token)); expect(again.unread).toBe(dotted);
    // Read rows stay read unless they are the moved one, which has a newer message.
    expect(dotted).toBe(21 - ids.filter((id, i) => i % 3 === 0 && id !== moved).length);
    const outsider = await actor(); await deny(listConversations(db, outsider.token, first.next), 404);
  });
  it("caps the unread count at 100", async () => {
    const owner = await actor();
    for (let i = 0; i < 101; i++) {
      const peer = await actor(), p = messagePair(owner.id, peer.id);
      await migration.query('INSERT INTO "DirectConversation" (id,"firstId","secondId","initiatorId","pendingMessages","lastMessageAt") VALUES ($1,$2,$3,$4,1,clock_timestamp())',
        [randomUUID(), p.firstId, p.secondId, peer.id]);
    }
    expect(await countUnreadConversations(db, owner.token)).toBe(100);
    expect((await listConversations(db, owner.token)).unread).toBe(100);
  });
  it("keeps my own reply read for me after a database clock step back", async () => {
    const p = await pair();
    // The replying person has not marked anything read yet (no read time).
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    // Model a clock that was ahead for the first message and then stepped back:
    // the stored times sit one minute in the future, so the reply's clock
    // reading is earlier than lastMessageAt (which keeps the later time).
    await migration.query('UPDATE "DirectMessage" SET "createdAt"="createdAt"+interval \'1 minute\' WHERE id=$1', [p.messageId]);
    await migration.query(`UPDATE "DirectConversation" SET "lastMessageAt"="lastMessageAt"+interval '1 minute',
      "firstReadAt"="firstReadAt"+interval '1 minute', "secondReadAt"="secondReadAt"+interval '1 minute' WHERE id=$1`, [p.conversationId]);
    const ahead = (await markers(p.conversationId)).lastMessageAt;
    const reply = await sendMessage(db, p.b.token, p.conversationId, input("Reply after a clock step"));
    expect((await messageTime(reply.messageId)).getTime()).toBeLessThan(ahead.getTime());
    const after = await markers(p.conversationId);
    expect(after.lastMessageAt).toEqual(ahead);
    expect(readTime(after, p.b.id)).toEqual(ahead);
    expect(await countUnreadConversations(db, p.b.token)).toBe(0);
  });
  it("returns the other person's messages newer than the shown one with my send, and with its retry", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    const shown = (await sendMessage(db, p.b.token, p.conversationId, input("Shown reply"))).messageId;
    // While B types, A sends two messages; B's own other-device message is not "newer from the other person".
    const first = await sendMessage(db, p.a.token, p.conversationId, input("Arrived 1 وصلت"));
    await sendMessage(db, await secondSession(p.b), p.conversationId, input("B's other device"));
    const second = await sendMessage(db, p.a.token, p.conversationId, input("Arrived 2"));
    const reply = input("B's new reply");
    const sent = await sendMessage(db, p.b.token, p.conversationId, { ...reply, after: shown });
    expect(sent.newer.map(row => [row.id, row.body, row.mine])).toEqual([[first.messageId, "Arrived 1 وصلت", false], [second.messageId, "Arrived 2", false]]);
    expect(sent.more).toBe(false); expect(sent.createdAt).toEqual(await messageTime(sent.messageId));
    const retried = await sendMessage(db, p.b.token, p.conversationId, { ...reply, after: shown });
    expect(retried).toEqual(sent);
    expect((await sendMessage(db, p.b.token, p.conversationId, { ...input(), after: second.messageId })).newer).toEqual([]);
    expect((await sendMessage(db, p.b.token, p.conversationId, input())).newer).toEqual([]);
    expect(Object.keys(sent).sort()).toEqual(["conversationId", "createdAt", "messageId", "more", "newer", "unread"]); expect(sent.unread).toBe(0);
    expect(Object.keys(sent.newer[0]).sort()).toEqual(["body", "createdAt", "id", "mine"]);
  });
  it("caps the send's newer messages at 50 and flags more", async () => {
    const p = await pair();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    const shown = (await sendMessage(db, p.b.token, p.conversationId, input("Shown"))).messageId;
    const base = await messageTime(shown);
    for (let i = 1; i <= 51; i++) {
      await migration.query('INSERT INTO "DirectMessage" (id,"conversationId","senderId","submissionKey",body,"createdAt") VALUES ($1,$2,$3,$4,$5,$6)',
        [randomUUID(), p.conversationId, p.a.id, digest(randomUUID()), `Arrived ${i}`, new Date(base.getTime() + i)]);
    }
    const sent = await sendMessage(db, p.b.token, p.conversationId, { ...input(), after: shown });
    expect(sent.newer).toHaveLength(50); expect(sent.more).toBe(true);
    expect(sent.newer[0].body).toBe("Arrived 1"); expect(sent.newer[49].body).toBe("Arrived 50");
  });
  it("refuses a shown message from another conversation, an unknown one or one on a first contact, writing nothing", async () => {
    const p = await pair(), q = await pair(), stranger = await actor();
    await decideConversation(db, p.b.token, p.conversationId, "accept");
    const before = await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } });
    await deny(sendMessage(db, p.b.token, p.conversationId, { ...input(), after: q.messageId }), 404);
    await deny(sendMessage(db, p.b.token, p.conversationId, { ...input(), after: randomUUID() }), 404);
    await deny(contactPerson(db, stranger.token, p.a.directoryId, { ...input(), after: p.messageId }), 404);
    await expect(sendMessage(db, p.b.token, p.conversationId, { ...input(), after: "not-an-id" })).rejects.toThrow();
    expect(await db.directConversation.findUniqueOrThrow({ where: { id: p.conversationId } })).toEqual(before);
    expect(await db.directMessage.count({ where: { conversationId: p.conversationId } })).toBe(1);
    expect(await db.directConversation.count({ where: messagePair(stranger.id, p.a.id) })).toBe(0);
  });
  it("keeps the read-mark budget separate from reading history", async () => {
    const p = await pair();
    for (let i = 0; i < 30; i++) await markConversationRead(db, p.b.token, p.conversationId, { upTo: p.messageId });
    await deny(markConversationRead(db, p.b.token, p.conversationId, { upTo: p.messageId }), 429);
    expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m4-message-mark-read:${p.b.id}`) } })).hits).toBe(30);
    expect((await readMessages(db, p.b.token, p.conversationId)).items).toHaveLength(1);
  });
});
