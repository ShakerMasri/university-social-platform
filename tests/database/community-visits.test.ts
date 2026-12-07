import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../../src/generated/prisma/client";
import { createLocalDatabase } from "../../src/server/database/client";
import { normalizeEmail } from "../../src/server/database/validation";
import { confirmSignIn, logout, requestSignIn, updateOwnProfile } from "../../src/server/identity/service";
import { digest, newToken } from "../../src/server/identity/policy";
import { changeMembership, createCommunity } from "../../src/server/communities/service";
import { communityViewedBudget, countNewPosts, listMemberCommunitiesWithNewCounts, listNavCommunities, markCommunityViewed } from "../../src/server/communities/visits";
import { newPostCountLimit } from "../../src/server/communities/policy";
import { formatNewCount } from "../../src/i18n/new-counts";
import { createPost, listPosts } from "../../src/server/posts/service";
import { postTimeWaitLimitSeconds, waitForPostTime } from "../../src/server/communities/clock";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

// "N new" counts and visit rows (plan C4, owner decisions 2026-11-27 to 2026-11-29).
const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE, upgrade = process.env.M5_VISITS_UPGRADE_DATABASE;
for (const selected of [name, upgrade]) if (!manifest.databases.some((d) => d.name === selected && d.kind === "test" && d.ready)) throw new Error("Owned community visit test targets required");
let db: Awaited<ReturnType<typeof createLocalDatabase>>, migration: Client;
const options = { rateKey: randomBytes(32).toString("hex"), domains: ["university.test"] };
let sequence = 0;
beforeAll(async () => {
  db = await createLocalDatabase(databaseUrl(manifest, name!, "runtime"));
  const url = databaseUrl(manifest, name!, "migration");
  await assertDatabaseIdentity(url, manifest, "migration");
  migration = new Client(withSessionOptions({ connectionString: url })); await migration.connect();
});
afterAll(async () => { await db?.$disconnect(); await migration?.end(); });

type Actor = { token: string; id: string };
async function user(): Promise<Actor> {
  const email = `c4.${randomUUID()}@university.test`, browser = newToken(), ip = `198.51.101.${++sequence % 250}`;
  let token = "";
  await requestSignIn(db, options, { email, browser, ip }, async (message) => { token = message.token; });
  const session = await confirmSignIn(db, options, { token, browser, ip });
  if (!session) throw new Error("Synthetic visit identity failed");
  await updateOwnProfile(db, session.token, "عضو Visits");
  const record = await db.user.findUniqueOrThrow({ where: { emailKey: normalizeEmail(email).emailKey } });
  return { token: session.token, id: record.id };
}
// Database times have millisecond precision; keep consecutive steps apart.
const pause = () => new Promise((resolve) => setTimeout(resolve, 15));
const community = async (owner: Actor, visibility: "PUBLIC" | "PRIVATE" = "PUBLIC", communityName = "مجتمع Visits") =>
  (await createCommunity(db, owner.token, { name: communityName, description: "Synthetic", visibility })).id;
const membership = (actor: Actor, id: string, action: "join" | "leave") => changeMembership(db, actor.token, id, { action });
const decide = (owner: Actor, id: string, action: "approve" | "remove", target: Actor) => changeMembership(db, owner.token, id, { action, userId: target.id });
async function post(author: Actor, id: string) {
  await pause();
  await createPost(db, author.token, id, { requestId: randomUUID(), type: "DISCUSSION", title: "New منشور", body: "Synthetic body" });
}
async function counts(actor: Actor) {
  return Object.fromEntries((await listMemberCommunitiesWithNewCounts(db, actor.token)).items.map(item => [item.id, item.newCount]));
}
const visitRows = async (actor: Actor, id: string) =>
  Number((await migration.query('SELECT count(*) FROM "CommunityVisit" WHERE "userId" = $1 AND "communityId" = $2', [actor.id, id])).rows[0].count);
const allVisitRows = async () => Number((await migration.query('SELECT count(*) FROM "CommunityVisit"')).rows[0].count);
const denied = (result: Promise<unknown>, status: number) => expect(result).rejects.toMatchObject({ status });
// A list read time far ahead: the server caps it at the database's current time.
const latest = 8_640_000_000_000_000;
async function staleVisit(actor: Actor, id: string) {
  // A row the application would never leave behind, to prove the deletion path.
  await migration.query('INSERT INTO "CommunityVisit" ("userId", "communityId", "lastViewedAt") VALUES ($1, $2, now()) ON CONFLICT DO NOTHING', [actor.id, id]);
}
async function removeCorpus(communityIds: string[], userIds: string[]) {
  await migration.query("BEGIN");
  try {
    await migration.query('DELETE FROM "CommunityVisit" WHERE "communityId" = ANY($1::uuid[])', [communityIds]);
    await migration.query('DELETE FROM "Post" WHERE "communityId" = ANY($1::uuid[])', [communityIds]);
    await migration.query('DELETE FROM "CommunityMembership" WHERE "communityId" = ANY($1::uuid[])', [communityIds]);
    await migration.query('DELETE FROM "Community" WHERE id = ANY($1::uuid[])', [communityIds]);
    await migration.query('DELETE FROM "User" WHERE id = ANY($1::uuid[])', [userIds]);
    await migration.query("COMMIT");
  } catch (error) { await migration.query("ROLLBACK"); throw error; }
}
async function bulkPosts(author: Actor, id: string, count: number) {
  await pause();
  await migration.query(`INSERT INTO "Post" (id, "communityId", "authorId", type, title, body)
    SELECT gen_random_uuid(), $1, $2, 'DISCUSSION', 'Bulk', 'Synthetic' FROM generate_series(1, $3::integer)`, [id, author.id, count]);
}

describe("community visits and new post counts", () => {
  it("adds the visit table to populated history without changing existing records", async () => {
    const url = databaseUrl(manifest, upgrade!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
    const client = new Client(withSessionOptions({ connectionString: url })); await client.connect();
    try {
      const version = "20261129000000_m5_community_visits";
      for (const file of readdirSync("prisma/migrations").filter(file => /^\d/.test(file) && file < version).sort()) await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      const owner = randomUUID(), id = randomUUID();
      await client.query('INSERT INTO "User" (id,email,"emailKey","updatedAt") VALUES ($1,\'visits-old@university.test\',\'visits-old@university.test\',now())', [owner]);
      await client.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility) VALUES ($1,$2,\'Existing\',\'History\',\'PUBLIC\')', [id, owner]);
      await client.query('INSERT INTO "CommunityMembership" ("communityId","userId",status) VALUES ($1,$2,\'MEMBER\')', [id, owner]);
      await client.query('INSERT INTO "Post" (id,"communityId","authorId",type,title,body) VALUES (gen_random_uuid(),$1,$2,\'QUESTION\',\'Kept\',\'Body\')', [id, owner]);
      const snapshot = async () => (await client.query('SELECT (SELECT jsonb_agg(u) FROM "User" u) AS users, (SELECT jsonb_agg(c) FROM "Community" c) AS communities, (SELECT jsonb_agg(m) FROM "CommunityMembership" m) AS memberships, (SELECT jsonb_agg(p) FROM "Post" p) AS posts')).rows;
      const before = await snapshot();
      await client.query(readFileSync(`prisma/migrations/${version}/migration.sql`, "utf8"));
      expect(await snapshot()).toEqual(before);
      expect((await client.query('SELECT count(*)::integer AS count FROM "CommunityVisit"')).rows[0].count).toBe(0);
    } finally { await client.end(); }
  });

  it("lets the runtime role change only the visit time, never whose visit or which community", async () => {
    const owner = await user(), id = await community(owner);
    await markCommunityViewed(db, owner.token, id, latest);
    for (const sql of ['UPDATE "CommunityVisit" SET "userId" = $1', 'UPDATE "CommunityVisit" SET "communityId" = $1']) await expect(db.$executeRawUnsafe(sql, randomUUID())).rejects.toThrow();
  });

  it("counts other members' posts since the last visit, never the viewer's own, and clears on a visit", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    await post(owner, id); await post(owner, id); await post(reader, id);
    expect((await counts(reader))[id]).toBe(2);
    expect((await counts(owner))[id]).toBe(1);
    await pause(); await markCommunityViewed(db, reader.token, id, latest);
    expect((await counts(reader))[id]).toBe(0);
    expect(await visitRows(reader, id)).toBe(1);
    await post(owner, id);
    expect((await counts(reader))[id]).toBe(1);
  });

  it("never stores a visit for a non-member, a pending requester, a removed member or a missing community", async () => {
    const owner = await user(), outsider = await user(), requester = await user(), removed = await user();
    const open = await community(owner), closed = await community(owner, "PRIVATE");
    const before = await allVisitRows();
    await denied(markCommunityViewed(db, outsider.token, open, latest), 403);
    await membership(requester, closed, "join");
    await denied(markCommunityViewed(db, requester.token, closed, latest), 404);
    await membership(requester, open, "join"); await membership(requester, open, "leave");
    await denied(markCommunityViewed(db, requester.token, open, latest), 403);
    await membership(removed, open, "join"); await decide(owner, open, "remove", removed);
    await denied(markCommunityViewed(db, removed.token, open, latest), 403);
    await denied(markCommunityViewed(db, outsider.token, randomUUID(), latest), 404);
    expect(await allVisitRows()).toBe(before);
    // Nor do they get a count, even when asked for that community directly.
    for (const actor of [outsider, requester, removed]) {
      expect(await counts(actor)).toEqual({});
      expect(await db.$transaction(tx => countNewPosts(tx, actor.id, [open, closed]))).toEqual(new Map());
    }
  });

  it("does not count posts from the time away after leaving and rejoining a public community", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    await post(owner, id);
    await markCommunityViewed(db, reader.token, id, latest);
    await post(owner, id);
    expect((await counts(reader))[id]).toBe(1);
    await pause(); await membership(reader, id, "leave");
    expect(await visitRows(reader, id)).toBe(0);
    expect(await counts(reader)).toEqual({});
    await post(owner, id); await post(owner, id);
    await pause(); await membership(reader, id, "join");
    expect((await counts(reader))[id]).toBe(0);
    await post(owner, id);
    expect((await counts(reader))[id]).toBe(1);
  });

  it("deletes the visit row in the same change as leaving, removal and rejection", async () => {
    const owner = await user(), leaver = await user(), removed = await user(), rejected = await user();
    const open = await community(owner), closed = await community(owner, "PRIVATE");
    await membership(leaver, open, "join"); await markCommunityViewed(db, leaver.token, open, latest);
    expect(await visitRows(leaver, open)).toBe(1);
    await membership(leaver, open, "leave");
    expect(await visitRows(leaver, open)).toBe(0);

    await membership(removed, open, "join"); await markCommunityViewed(db, removed.token, open, latest);
    await decide(owner, open, "remove", removed);
    expect(await visitRows(removed, open)).toBe(0);

    await membership(rejected, closed, "join"); await staleVisit(rejected, closed);
    await decide(owner, closed, "remove", rejected);
    expect(await visitRows(rejected, closed)).toBe(0);

    // A failure after the membership delete rolls back both rows together.
    const kept = await user(); await membership(kept, open, "join"); await markCommunityViewed(db, kept.token, open, latest);
    await migration.query('CREATE FUNCTION public.usp_c4_fail_visit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION \'synthetic failure\'; END $$');
    await migration.query('CREATE TRIGGER usp_c4_fail_visit BEFORE DELETE ON "CommunityVisit" FOR EACH ROW EXECUTE FUNCTION public.usp_c4_fail_visit()');
    try { await expect(membership(kept, open, "leave")).rejects.toThrow(); }
    finally { await migration.query('DROP TRIGGER usp_c4_fail_visit ON "CommunityVisit"'); await migration.query('DROP FUNCTION public.usp_c4_fail_visit()'); }
    expect(await visitRows(kept, open)).toBe(1);
    expect((await counts(kept))[open]).toBe(0);
  });

  it("hides the count once access is removed or the session is revoked", async () => {
    const owner = await user(), reader = await user(), id = await community(owner, "PRIVATE");
    await membership(reader, id, "join"); await decide(owner, id, "approve", reader);
    await post(owner, id);
    expect((await counts(reader))[id]).toBe(1);
    expect((await listNavCommunities(db, reader.token, "en")).items.map(item => item.id)).toContain(id);
    await decide(owner, id, "remove", reader);
    expect(await counts(reader)).toEqual({});
    expect((await listNavCommunities(db, reader.token, "en")).items.map(item => item.id)).not.toContain(id);

    const revoked = await user(); await membership(revoked, id, "join"); await decide(owner, id, "approve", revoked);
    await logout(db, revoked.token);
    await denied(listMemberCommunitiesWithNewCounts(db, revoked.token), 401);
    await denied(listNavCommunities(db, revoked.token, "en"), 401);
    await denied(markCommunityViewed(db, revoked.token, id, latest), 401);
  });

  it("counts posts made while a join request was pending once it is approved", async () => {
    const owner = await user(), requester = await user(), id = await community(owner, "PRIVATE");
    await membership(requester, id, "join");
    await post(owner, id); await post(owner, id);
    expect(await counts(requester)).toEqual({});
    await decide(owner, id, "approve", requester);
    expect((await counts(requester))[id]).toBe(2);
  });

  it("stops counting at the cap and shows 99+, while 99 shows as 99", async () => {
    const owner = await user(), reader = await user(), capped = await community(owner), exact = await community(owner);
    await membership(reader, capped, "join"); await membership(reader, exact, "join");
    await bulkPosts(owner, capped, 150); await bulkPosts(owner, exact, 99);
    const shown = await counts(reader);
    expect(shown[capped]).toBe(newPostCountLimit);
    expect(formatNewCount(shown[capped], "en")).toBe("99+");
    expect(shown[exact]).toBe(99);
    expect(formatNewCount(shown[exact], "en")).toBe("99");
  });

  // Owner, 2026-12-01: post times and visit times must come from one clock.
  // Prisma fills @default(now()) from the app server's clock, which in a
  // deployment can run behind (or ahead of) the database's.
  it("counts a post made after the list the viewer saw even when the app server's clock runs behind the database's", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    const seen = (await listPosts(db, reader.token, id)).loadedAt;
    expect(await markCommunityViewed(db, reader.token, id, seen)).toMatchObject({ advanced: true });
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 2000 });
    try {
      await createPost(db, owner.token, id, { requestId: randomUUID(), type: "DISCUSSION", title: "After the visit منشور", body: "Synthetic body" });
    } finally { vi.useRealTimers(); }
    expect((await counts(reader))[id]).toBe(1);
  });

  it("counts a post made after joining even when the app server's clock runs ahead of the database's", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2000 });
    try { await membership(reader, id, "join"); } finally { vi.useRealTimers(); }
    await post(owner, id);
    expect((await counts(reader))[id]).toBe(1);
  });

  // P3-11 (Stage 8): the owner joins when creating; that join time is on the
  // database clock too, so an app clock ahead cannot hide the first posts.
  it("counts a post made after creating the community even when the app server's clock runs ahead of the database's", async () => {
    const owner = await user(), member = await user();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2000 });
    let id: string;
    try { id = await community(owner); } finally { vi.useRealTimers(); }
    const [{ joinedAt, now }] = await migration.query<{ joinedAt: Date; now: Date }>('SELECT "createdAt" AS "joinedAt", clock_timestamp() AS now FROM "CommunityMembership" WHERE "communityId" = $1 AND "userId" = $2', [id, owner.id]).then(result => result.rows);
    expect(joinedAt.getTime()).toBeLessThanOrEqual(now.getTime());
    await membership(member, id, "join");
    await post(member, id);
    expect((await counts(owner))[id]).toBe(1);
  });

  // Review P2-1: a backward clock step must never make posting sleep with the lock held.
  it("caps the post-time wait even when the post time is far ahead of the database clock", async () => {
    const started = performance.now();
    await db.$transaction(tx => waitForPostTime(tx, Date.now() + 60_000));
    expect(performance.now() - started).toBeLessThan(1000);
    expect(postTimeWaitLimitSeconds).toBeLessThanOrEqual(0.002);
  });

  // Guards the lock order behind clock.ts: a post saved after the list the
  // viewer saw counts as new, even when its transaction began before that
  // list was read. (It also passed before the one-clock fix, because Prisma
  // stamped the time at insert, after the lock.)
  it("counts a post that waited for the community lock while the viewer read the list", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    // A reader holding the community's shared lock, like a posts list read.
    const listRead = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await listRead.connect();
    let pending: Promise<unknown> | undefined;
    try {
      await listRead.query("BEGIN");
      await listRead.query("SELECT pg_advisory_xact_lock_shared(hashtextextended($1::text, 0))", [id]);
      const readerPid = Number((await listRead.query("SELECT pg_backend_pid() AS pid")).rows[0].pid);
      // The post starts now and waits for the exclusive lock.
      pending = createPost(db, owner.token, id, { requestId: randomUUID(), type: "DISCUSSION", title: "Waited منشور", body: "Synthetic body" });
      await expect.poll(async () => Number((await migration.query(
        "SELECT count(*) FROM pg_stat_activity WHERE $1::integer = ANY(pg_blocking_pids(pid))", [readerPid])).rows[0].count), { timeout: 5000 }).toBe(1);
      // The list's read time, taken under the lock, after the post began.
      const seen = Number((await listRead.query("SELECT (extract(epoch FROM date_trunc('milliseconds', clock_timestamp())) * 1000)::bigint AS ms")).rows[0].ms);
      await listRead.query("COMMIT");
      await pending;
      expect(await markCommunityViewed(db, reader.token, id, seen)).toMatchObject({ advanced: true });
      expect((await counts(reader))[id]).toBe(1);
    } finally {
      await listRead.query("ROLLBACK").catch(() => undefined);
      await pending?.catch(() => undefined);
      await listRead.end();
    }
  });

  it("saves a visit as of the list the viewer saw: posts after it stay new, an older time never replaces a newer one, and the future is capped", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    await post(owner, id);
    const seen = (await listPosts(db, reader.token, id)).loadedAt;
    await post(owner, id); // made after the list the reader saw (a page later restored by Back)
    const stored = async () => ((await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1 AND "communityId" = $2', [reader.id, id])).rows[0]?.lastViewedAt as Date | undefined)?.getTime();
    expect(await markCommunityViewed(db, reader.token, id, seen)).toMatchObject({ advanced: true });
    expect(await stored()).toBe(seen);
    expect((await counts(reader))[id]).toBe(1);
    // An older time (or the same one re-sent by a cached page) changes nothing.
    for (const older of [seen - 60_000, seen]) {
      expect(await markCommunityViewed(db, reader.token, id, older)).toMatchObject({ advanced: false });
      expect(await stored()).toBe(seen);
    }
    expect((await counts(reader))[id]).toBe(1);
    // A time in the future is capped at the database's current time.
    const reply = await markCommunityViewed(db, reader.token, id, latest);
    expect(reply.advanced).toBe(true);
    expect(await stored()).toBeLessThanOrEqual(reply.savedAt);
    expect((await counts(reader))[id]).toBe(0);
    expect(await markCommunityViewed(db, reader.token, id, seen)).toMatchObject({ advanced: false });
    expect((await counts(reader))[id]).toBe(0);
    // Malformed times are refused before anything is written.
    for (const value of [0, -1, 1.5, "1", null, latest + 1]) await expect(markCommunityViewed(db, reader.token, id, value)).rejects.toThrow();
  });

  it("never moves the visit time backwards under concurrent or late marks", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    await Promise.all(Array.from({ length: 6 }, () => markCommunityViewed(db, reader.token, id, latest)));
    expect(await visitRows(reader, id)).toBe(1);
    await migration.query('UPDATE "CommunityVisit" SET "lastViewedAt" = now() + interval \'1 day\' WHERE "userId" = $1 AND "communityId" = $2', [reader.id, id]);
    const later = (await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1 AND "communityId" = $2', [reader.id, id])).rows[0].lastViewedAt as Date;
    await markCommunityViewed(db, reader.token, id, latest);
    const after = (await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1 AND "communityId" = $2', [reader.id, id])).rows[0].lastViewedAt as Date;
    expect(after.getTime()).toBe(later.getTime());
  });

  it("fails a mark beyond the 30 in the window without touching the visit", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    await membership(reader, id, "join");
    await markCommunityViewed(db, reader.token, id, latest);
    const before = (await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1', [reader.id])).rows[0].lastViewedAt as Date;
    await migration.query('UPDATE "IdentityRateLimit" SET hits = $2 WHERE "keyDigest" = $1', [digest(`${communityViewedBudget}:${reader.id}`), 29]);
    await pause(); await markCommunityViewed(db, reader.token, id, latest);
    await denied(markCommunityViewed(db, reader.token, id, latest), 429);
    const after = (await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1', [reader.id])).rows[0].lastViewedAt as Date;
    expect(after.getTime()).toBeGreaterThan(before.getTime());
    const last = after.getTime();
    await denied(markCommunityViewed(db, reader.token, id, latest), 429);
    expect(((await migration.query('SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = $1', [reader.id])).rows[0].lastViewedAt as Date).getTime()).toBe(last);
  });

  it("deletes visit rows with the user or the community", async () => {
    const owner = randomUUID(), visitor = randomUUID(), first = randomUUID(), second = randomUUID();
    await migration.query('INSERT INTO "User" (id, email, "emailKey", "updatedAt") SELECT id, id::text || \'@university.test\', id::text || \'@university.test\', now() FROM unnest($1::uuid[]) id', [[owner, visitor]]);
    await migration.query('INSERT INTO "Community" (id, "ownerId", name, description, visibility) SELECT id, $2, \'Cascade\', \'\', \'PUBLIC\' FROM unnest($1::uuid[]) id', [[first, second], owner]);
    await migration.query('INSERT INTO "CommunityVisit" ("userId", "communityId", "lastViewedAt") VALUES ($1, $2, now()), ($1, $3, now()), ($4, $3, now())', [visitor, first, second, owner]);
    await migration.query('DELETE FROM "User" WHERE id = $1', [visitor]);
    expect(Number((await migration.query('SELECT count(*) FROM "CommunityVisit" WHERE "userId" = $1', [visitor])).rows[0].count)).toBe(0);
    expect(Number((await migration.query('SELECT count(*) FROM "CommunityVisit" WHERE "communityId" = $1', [second])).rows[0].count)).toBe(1);
    await migration.query('DELETE FROM "Community" WHERE id = $1', [second]);
    expect(Number((await migration.query('SELECT count(*) FROM "CommunityVisit" WHERE "communityId" = $1', [second])).rows[0].count)).toBe(0);
  });

  it("lists the navigation's first ten communities alphabetically for each language, with the total", async () => {
    const owner = await user(), reader = await user();
    const names = ["Zoology", "هندسة", "algebra", "Course 10", "برمجة", "Course 2", "Physics", "أحياء", "Chemistry", "Biology", "Drawing", "كيمياء"];
    const ids = new Map<string, string>();
    for (const communityName of names) { const id = await community(owner, "PUBLIC", communityName); ids.set(id, communityName); await membership(reader, id, "join"); }
    const pending = await community(owner, "PRIVATE", "AAA pending"); await membership(reader, pending, "join");
    const english = await listNavCommunities(db, reader.token, "en");
    expect(english.total).toBe(12);
    expect(english.items.map(item => item.name)).toEqual(["algebra", "Biology", "Chemistry", "Course 2", "Course 10", "Drawing", "Physics", "Zoology", "أحياء", "برمجة"]);
    const arabic = await listNavCommunities(db, reader.token, "ar");
    expect(arabic.items.map(item => item.name)).toEqual(["أحياء", "برمجة", "كيمياء", "هندسة", "algebra", "Biology", "Chemistry", "Course 2", "Course 10", "Drawing"]);
    expect(english.items.every(item => ids.has(item.id) && item.newCount === 0)).toBe(true);
    expect(Object.keys(english.items[0]).sort()).toEqual(["id", "name", "newCount", "visibility"]);
  });

  it("reads every member community's count in one grouped query, and records the time on a large synthetic corpus", { timeout: 120000 }, async () => {
    // 500 member communities (the membership limit), 120 recent posts each, half visited.
    const reader = await user(), small = await user(), creators = Array.from({ length: 10 }, () => randomUUID());
    const ids = Array.from({ length: 500 }, () => randomUUID());
    await migration.query("BEGIN");
    try {
      await migration.query('INSERT INTO "User" (id, email, "emailKey", "updatedAt") SELECT id, \'c4.\' || id::text || \'@university.test\', \'c4.\' || id::text || \'@university.test\', now() FROM unnest($1::uuid[]) id', [creators]);
      await migration.query(`INSERT INTO "Community" (id, "ownerId", name, description, visibility, "createdAt")
        SELECT id, ($2::uuid[])[1 + (ordinal % 10)], 'Corpus ' || ordinal, '', 'PUBLIC', now() - interval '3 days' FROM unnest($1::uuid[]) WITH ORDINALITY AS c(id, ordinal)`, [ids, creators]);
      await migration.query(`INSERT INTO "CommunityMembership" ("communityId", "userId", status, "createdAt")
        SELECT id, $2, 'MEMBER', now() - interval '2 days' FROM unnest($1::uuid[]) id`, [ids, reader.id]);
      await migration.query(`INSERT INTO "Post" (id, "communityId", "authorId", type, title, body, "createdAt")
        SELECT gen_random_uuid(), c.id, ($2::uuid[])[1 + (c.ordinal % 10)], 'DISCUSSION', 'Corpus', 'Synthetic', now() - interval '1 day' + i * interval '1 second'
        FROM unnest($1::uuid[]) WITH ORDINALITY AS c(id, ordinal) CROSS JOIN generate_series(1, 120) i`, [ids, creators]);
      await migration.query(`INSERT INTO "CommunityVisit" ("userId", "communityId", "lastViewedAt")
        SELECT $2, id, now() - interval '1 day' + interval '60 seconds' FROM unnest($1::uuid[]) WITH ORDINALITY AS c(id, ordinal) WHERE ordinal % 2 = 0`, [ids, reader.id]);
      await migration.query("COMMIT");
    } catch (error) { await migration.query("ROLLBACK"); throw error; }
    await migration.query('ANALYZE "Post", "CommunityMembership", "CommunityVisit"');
    const smallCommunity = await community(small); await post(small, smallCommunity);

    const url = databaseUrl(manifest, name!, "runtime"); await assertDatabaseIdentity(url, manifest, "runtime");
    const events: Prisma.QueryEvent[] = [];
    const instrumented = new PrismaClient({ adapter: new PrismaPg(withSessionOptions({ connectionString: url })), log: [{ emit: "event", level: "query" }] });
    instrumented.$on("query", event => events.push(event));
    try {
      events.length = 0;
      await listMemberCommunitiesWithNewCounts(instrumented, small.token);
      const smallStatements = events.length;
      events.length = 0;
      const page = await listMemberCommunitiesWithNewCounts(instrumented, reader.token);
      expect(page.items).toHaveLength(500);
      // Unvisited: 120 new, capped at 100. Visited a minute in: 60 new.
      expect(page.items.filter(item => item.newCount === 100)).toHaveLength(250);
      expect(page.items.filter(item => item.newCount === 60)).toHaveLength(250);
      expect(events.length).toBe(smallStatements);
      expect(events.filter(event => event.query.includes('"CommunityVisit"'))).toHaveLength(1);

      const timings: number[] = [];
      for (let run = 0; run < 5; run++) {
        const started = performance.now();
        await instrumented.$transaction(tx => countNewPosts(tx, reader.id, ids));
        timings.push(performance.now() - started);
      }
      timings.sort((a, b) => a - b);
      // Recorded for the plan, never asserted: a slower machine must not fail this test (owner A2).
      mkdirSync(".cache", { recursive: true });
      writeFileSync(".cache/c4-count-timing.json", JSON.stringify({ communities: 500, postsPerCommunity: 120, runs: 5,
        medianMilliseconds: Math.round(timings[2]), maximumMilliseconds: Math.round(timings[4]) }));
    } finally {
      await instrumented.$disconnect();
      // Later suites share this database; remove the corpus so it cannot slow or crowd them.
      await removeCorpus(ids, creators);
    }
  });
});
