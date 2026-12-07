import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { createLocalDatabase } from "../../src/server/database/client";
import { normalizeEmail } from "../../src/server/database/validation";
import { confirmSignIn, requestSignIn, updateOwnProfile } from "../../src/server/identity/service";
import { digest, newToken } from "../../src/server/identity/policy";
import { changeMembership, createCommunity } from "../../src/server/communities/service";
import { createPost, listPosts, readPost } from "../../src/server/posts/service";
import { listFeed } from "../../src/server/feed/service";
import { listForYou } from "../../src/server/feed/for-you-service";
import { listSaved, setSaved } from "../../src/server/saved/service";
import { savedPageSize, savedWriteBudget } from "../../src/server/saved/policy";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

// Saved posts (plan C3 and the Stage 3 part (c) plan, owner decisions
// 2026-11-26 to 2026-12-01): private to their owner, gone with the user or the
// post, hidden while access is lost and back when it returns.
const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE, upgrade = process.env.M6_SAVED_UPGRADE_DATABASE;
for (const selected of [name, upgrade]) if (!manifest.databases.some((d) => d.name === selected && d.kind === "test" && d.ready)) throw new Error("Owned saved-post test targets required");
let db: Awaited<ReturnType<typeof createLocalDatabase>>, migration: Client;
const options = { rateKey: randomBytes(32).toString("hex"), domains: ["university.test"] };
const key = options.rateKey;
let sequence = 0;
beforeAll(async () => {
  db = await createLocalDatabase(databaseUrl(manifest, name!, "runtime"));
  const url = databaseUrl(manifest, name!, "migration");
  await assertDatabaseIdentity(url, manifest, "migration");
  migration = new Client(withSessionOptions({ connectionString: url })); await migration.connect();
});
afterAll(async () => { await db?.$disconnect(); await migration?.end(); });

type Actor = { token: string; id: string };
async function user(profile = true): Promise<Actor> {
  const email = `c3.${randomUUID()}@university.test`, browser = newToken(), ip = `198.51.102.${++sequence % 250}`;
  let token = "";
  await requestSignIn(db, options, { email, browser, ip }, async (message) => { token = message.token; });
  const session = await confirmSignIn(db, options, { token, browser, ip });
  if (!session) throw new Error("Synthetic saved-post identity failed");
  if (profile) await updateOwnProfile(db, session.token, "حافظ Saver");
  const record = await db.user.findUniqueOrThrow({ where: { emailKey: normalizeEmail(email).emailKey } });
  return { token: session.token, id: record.id };
}
const community = async (owner: Actor, visibility: "PUBLIC" | "PRIVATE" = "PUBLIC") =>
  (await createCommunity(db, owner.token, { name: `Saved ${visibility} مجتمع`, description: "Synthetic", visibility })).id;
const post = async (author: Actor, id: string, title = "Saved منشور") =>
  (await createPost(db, author.token, id, { requestId: randomUUID(), type: "QUESTION", title, body: "Synthetic body" })).id;
const save = (actor: Actor, id: string, postId: string, saved = true) => setSaved(db, actor.token, id, postId, { saved });
const list = (actor: Actor, after?: string) => listSaved(db, actor.token, new URLSearchParams(after === undefined ? {} : { after }), key);
const listed = async (actor: Actor) => (await list(actor)).items.map(item => item.id);
const rows = async (filter: { userId?: string; postId?: string }) => Number((await migration.query(
  'SELECT count(*) FROM "SavedPost" WHERE ($1::uuid IS NULL OR "userId" = $1) AND ($2::uuid IS NULL OR "postId" = $2)',
  [filter.userId ?? null, filter.postId ?? null])).rows[0].count);
const denied = (result: Promise<unknown>, status: number) => expect(result).rejects.toMatchObject({ status });
const join = (actor: Actor, id: string) => changeMembership(db, actor.token, id, { action: "join" });
const decide = (owner: Actor, id: string, action: "approve" | "remove", target: Actor) => changeMembership(db, owner.token, id, { action, userId: target.id });
const resetBudget = (actor: Actor) => migration.query('DELETE FROM "IdentityRateLimit" WHERE "keyDigest" = ANY($1)',
  [[digest(`${savedWriteBudget}:${actor.id}`), digest(`m6-saved-read:${actor.id}`)]]);

describe("saved posts", () => {
  it("adds the saved-post table to populated history without changing existing records", async () => {
    const url = databaseUrl(manifest, upgrade!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
    const client = new Client(withSessionOptions({ connectionString: url })); await client.connect();
    try {
      const version = "20261201000000_m6_saved_posts";
      for (const file of readdirSync("prisma/migrations").filter(file => /^\d/.test(file) && file < version).sort()) await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      const owner = randomUUID(), id = randomUUID();
      await client.query('INSERT INTO "User" (id,email,"emailKey","updatedAt") VALUES ($1,\'saved-old@university.test\',\'saved-old@university.test\',now())', [owner]);
      await client.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility) VALUES ($1,$2,\'Existing\',\'History\',\'PUBLIC\')', [id, owner]);
      await client.query('INSERT INTO "CommunityMembership" ("communityId","userId",status) VALUES ($1,$2,\'MEMBER\')', [id, owner]);
      await client.query('INSERT INTO "Post" (id,"communityId","authorId",type,title,body) VALUES (gen_random_uuid(),$1,$2,\'QUESTION\',\'Kept\',\'Body\')', [id, owner]);
      const snapshot = async () => (await client.query('SELECT (SELECT jsonb_agg(u ORDER BY u.id) FROM "User" u) AS users, (SELECT jsonb_agg(c ORDER BY c.id) FROM "Community" c) AS communities, (SELECT jsonb_agg(m ORDER BY m."userId") FROM "CommunityMembership" m) AS memberships, (SELECT jsonb_agg(p ORDER BY p.id) FROM "Post" p) AS posts')).rows[0];
      const before = await snapshot();
      await client.query(readFileSync(`prisma/migrations/${version}/migration.sql`, "utf8"));
      expect(await snapshot()).toEqual(before);
      expect((await client.query('SELECT count(*)::integer AS count FROM "SavedPost"')).rows[0].count).toBe(0);
    } finally { await client.end(); }
  });

  it("lets the runtime role add and remove saved rows but never change one", async () => {
    const owner = await user(), id = await community(owner), postId = await post(owner, id);
    await save(owner, id, postId);
    // Existing ids, so only the missing UPDATE privilege can refuse these.
    const other = await user(), otherPost = await post(owner, id);
    const runtime = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "runtime") })); await runtime.connect();
    try {
      for (const [sql, value] of [['UPDATE "SavedPost" SET "userId" = $1', other.id], ['UPDATE "SavedPost" SET "postId" = $1', otherPost]]) {
        await expect(runtime.query(sql, [value])).rejects.toMatchObject({ code: "42501" });
      }
      await expect(runtime.query('UPDATE "SavedPost" SET "createdAt" = now()')).rejects.toMatchObject({ code: "42501" });
    } finally { await runtime.end(); }
  });

  it("saves a public post for any verified user, without a profile name or membership, and keeps one row with the first time", async () => {
    const owner = await user(), reader = await user(false), id = await community(owner), postId = await post(owner, id);
    expect(await save(reader, id, postId)).toEqual({ saved: true });
    const first = (await migration.query('SELECT "createdAt" FROM "SavedPost" WHERE "userId" = $1 AND "postId" = $2', [reader.id, postId])).rows[0].createdAt;
    await new Promise(resolve => setTimeout(resolve, 15));
    expect(await save(reader, id, postId)).toEqual({ saved: true });
    expect((await migration.query('SELECT "createdAt" FROM "SavedPost" WHERE "userId" = $1 AND "postId" = $2', [reader.id, postId])).rows[0].createdAt).toEqual(first);
    expect(await rows({ userId: reader.id })).toBe(1);
    expect(await save(reader, id, postId, false)).toEqual({ saved: false });
    expect(await save(reader, id, postId, false)).toEqual({ saved: false });
    expect(await rows({ userId: reader.id })).toBe(0);
  });

  it("keeps one row under concurrent duplicate saves", async () => {
    const owner = await user(), reader = await user(), id = await community(owner), postId = await post(owner, id);
    const results = await Promise.all(Array.from({ length: 6 }, () => save(reader, id, postId)));
    expect(results.every(result => result.saved)).toBe(true);
    expect(await rows({ userId: reader.id, postId })).toBe(1);
  });

  it("allows a save exactly when the post page opens for that person, with the post page's 404 otherwise", async () => {
    const owner = await user(), member = await user(), pending = await user(), removed = await user(), outsider = await user();
    const privateId = await community(owner, "PRIVATE"), privatePost = await post(owner, privateId);
    const publicId = await community(owner), publicPost = await post(owner, publicId);
    for (const actor of [member, removed]) { await join(actor, privateId); await decide(owner, privateId, "approve", actor); }
    await join(pending, privateId);
    await decide(owner, privateId, "remove", removed);
    const outcome = (result: Promise<unknown>) => result.then(() => "opens", (error: { status?: number }) => error.status);
    for (const actor of [owner, member, pending, removed, outsider]) {
      for (const [id, postId] of [[privateId, privatePost], [publicId, publicPost]]) {
        const page = await outcome(readPost(db, actor.token, id, postId));
        expect(await outcome(save(actor, id, postId))).toBe(page);
      }
    }
    expect(await rows({ postId: privatePost })).toBe(2); // owner and member only
    expect(await rows({ postId: publicPost })).toBe(5);
    // A post id from another community, an unknown post and an unknown community answer like the post page.
    for (const [id, postId] of [[privateId, publicPost], [privateId, randomUUID()], [randomUUID(), privatePost]]) {
      expect(await outcome(save(member, id, postId))).toBe(await outcome(readPost(db, member.token, id, postId)));
      expect(await outcome(save(member, id, postId))).toBe(404);
    }
    await denied(setSaved(db, undefined, privateId, privatePost, { saved: true }), 401);
  });

  it("answers an unsave identically whether the row, post or community exists or can be read", async () => {
    const owner = await user(), reader = await user(), outsider = await user();
    const privateId = await community(owner, "PRIVATE"), privatePost = await post(owner, privateId);
    const publicId = await community(owner), publicPost = await post(owner, publicId);
    await save(reader, publicId, publicPost);
    for (const [id, postId] of [[publicId, publicPost], [privateId, privatePost], [randomUUID(), randomUUID()], [publicId, privatePost]]) {
      expect(await save(outsider, id, postId, false)).toEqual({ saved: false });
    }
    // Another user's unsave never touches the reader's row.
    expect(await rows({ userId: reader.id, postId: publicPost })).toBe(1);
    // Unsave with the wrong community leaves the row in place.
    expect(await save(reader, privateId, publicPost, false)).toEqual({ saved: false });
    expect(await rows({ userId: reader.id, postId: publicPost })).toBe(1);
  });

  // Owner's evidence test (2026-12-01): shown failing with the hiding removed.
  it("hides a saved private post after removal, keeps the row, allows unsaving, and shows it again on rejoin", async () => {
    const owner = await user(), member = await user(), id = await community(owner, "PRIVATE"), postId = await post(owner, id, "Members only محفوظ");
    await join(member, id); await decide(owner, id, "approve", member);
    await save(member, id, postId);
    expect(await listed(member)).toEqual([postId]);
    await decide(owner, id, "remove", member);
    expect(await listed(member)).toEqual([]);
    expect(await rows({ userId: member.id, postId })).toBe(1);
    await denied(save(member, id, postId), 404);
    await join(member, id); await decide(owner, id, "approve", member);
    expect(await listed(member)).toEqual([postId]);
    // Leaving works the same way, and unsaving needs no access.
    await changeMembership(db, member.token, id, { action: "leave" });
    expect(await listed(member)).toEqual([]);
    expect(await save(member, id, postId, false)).toEqual({ saved: false });
    expect(await rows({ userId: member.id, postId })).toBe(0);
  });

  it("keeps saves private: other users never see them in lists or in the saved flags", async () => {
    const owner = await user(), first = await user(), second = await user(), id = await community(owner), postId = await post(owner, id);
    await join(first, id); await join(second, id);
    await save(first, id, postId);
    expect(await listed(first)).toEqual([postId]);
    expect(await listed(second)).toEqual([]);
    const flag = async (actor: Actor) => ({
      page: (await listPosts(db, actor.token, id)).items.find(item => item.id === postId)?.saved,
      post: (await readPost(db, actor.token, id, postId)).saved,
      feed: (await listFeed(db, actor.token, new URLSearchParams(), key)).items.find(item => item.id === postId)?.saved,
      forYou: (await listForYou(db, actor.token, new URLSearchParams(), key)).items.find(item => item.id === postId)?.saved,
    });
    expect(await flag(first)).toEqual({ page: true, post: true, feed: true, forYou: true });
    expect(await flag(second)).toEqual({ page: false, post: false, feed: false, forYou: false });
    // One user's cursor is refused for another.
    for (let index = 0; index < savedPageSize; index++) await save(first, id, await post(owner, id));
    const next = (await list(first)).next;
    expect(next).not.toBeNull();
    await denied(list(second, next!), 409);
    await denied(listSaved(db, undefined, new URLSearchParams(), key), 401);
  });

  it("lists newest saved first, 20 per page, across equal save times, and keeps going after the last item is unsaved", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    const posts: string[] = [];
    for (let index = 0; index < 25; index++) posts.push(await post(owner, id, `Paged ${index}`));
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt")
      SELECT $1, unnest($2::uuid[]), '2026-11-30T10:00:00.000Z'`, [reader.id, posts.slice(0, 20)]);
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt")
      SELECT $1, unnest($2::uuid[]), '2026-11-30T11:00:00.000Z'`, [reader.id, posts.slice(20)]);
    const newest = [...posts.slice(20)].sort().reverse(), older = [...posts.slice(0, 20)].sort().reverse();
    const first = await list(reader);
    expect(first.items.map(item => item.id)).toEqual([...newest, ...older.slice(0, 15)]);
    expect(first.items.every(item => item.saved && item.communityName)).toBe(true);
    // Unsaving the page's last item does not break the next page.
    await save(reader, id, first.items.at(-1)!.id, false);
    const second = await list(reader, first.next!);
    expect(second.items.map(item => item.id)).toEqual(older.slice(15));
    expect(second.next).toBeNull();
    // An edited cursor is refused.
    const [postId, time, signature] = first.next!.split(".");
    await denied(list(reader, `${postId}.${Number(time) + 1}.${signature}`), 409);
    await expect(listSaved(db, reader.token, new URLSearchParams({ after: first.next!, extra: "1" }), key)).rejects.toThrow();
  });

  it("skips many hidden saves without a false next page", async () => {
    const owner = await user(), reader = await user(), openId = await community(owner), closedId = await community(owner, "PRIVATE");
    // Inserted directly: the app's post budget is 30 per 15 minutes.
    const bulk = async (id: string, count: number) => (await migration.query(`INSERT INTO "Post" (id, "communityId", "authorId", type, title, body)
      SELECT gen_random_uuid(), $1, $2, 'DISCUSSION', 'Bulk', 'Synthetic' FROM generate_series(1, $3::integer) RETURNING id`, [id, owner.id, count])).rows.map(row => row.id as string);
    const open = await bulk(openId, 3), closed = await bulk(closedId, 45);
    // The hidden saves are newer, so the list must read past them.
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-29T10:00:00.000Z'`, [reader.id, open]);
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-29T11:00:00.000Z'`, [reader.id, closed]);
    const page = await list(reader);
    expect(page.items.map(item => item.id).sort()).toEqual([...open].sort());
    expect(page.next).toBeNull();
    // Joining brings the hidden ones back, newest first, 20 per page.
    await join(reader, closedId); await decide(owner, closedId, "approve", reader);
    const first = await list(reader);
    expect(first.items).toHaveLength(savedPageSize);
    expect(first.items.every(item => closed.includes(item.id))).toBe(true);
    const second = await list(reader, first.next!), third = await list(reader, second.next!);
    expect(new Set([...first.items, ...second.items, ...third.items].map(item => item.id)).size).toBe(48);
    expect(third.next).toBeNull();
  });

  // Review P3-1: more hidden saves than one request reads (5 steps of 21 rows).
  it("keeps paging past more than 105 hidden saves to the visible ones, never ending the list early", async () => {
    const owner = await user(), reader = await user(), openId = await community(owner), closedId = await community(owner, "PRIVATE");
    const bulk = async (id: string, count: number) => (await migration.query(`INSERT INTO "Post" (id, "communityId", "authorId", type, title, body)
      SELECT gen_random_uuid(), $1, $2, 'DISCUSSION', 'Bulk', 'Synthetic' FROM generate_series(1, $3::integer) RETURNING id`, [id, owner.id, count])).rows.map(row => row.id as string);
    const open = await bulk(openId, 2), closed = await bulk(closedId, 130);
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-28T10:00:00.000Z'`, [reader.id, open]);
    await migration.query(`INSERT INTO "SavedPost" ("userId", "postId", "createdAt") SELECT $1, unnest($2::uuid[]), '2026-11-28T11:00:00.000Z'`, [reader.id, closed]);
    const first = await list(reader);
    // The first request reads only hidden rows: no items, but the list is not over.
    expect(first.items).toEqual([]);
    expect(first.next).not.toBeNull();
    const seen: string[] = [];
    let next: string | null = first.next, requests = 1;
    while (next) {
      const page = await list(reader, next);
      seen.push(...page.items.map(item => item.id));
      next = page.next; requests++;
      expect(requests).toBeLessThan(5);
    }
    expect(seen.sort()).toEqual([...open].sort());
  });

  it("goes with the post and with the user", async () => {
    const owner = await user(), reader = await user(), id = await community(owner);
    const kept = await post(owner, id), removed = await post(owner, id);
    await save(reader, id, kept); await save(reader, id, removed); await save(owner, id, removed);
    // Posts cannot be deleted in the app yet; the rule is enforced by the table.
    await migration.query('DELETE FROM "Post" WHERE id = $1', [removed]);
    expect(await rows({ postId: removed })).toBe(0);
    expect(await rows({ userId: reader.id, postId: kept })).toBe(1);
    // Users cannot be deleted in the app yet either. This reader joined
    // nothing and voted on nothing, so only its sign-in records go with it.
    await migration.query("BEGIN");
    try {
      await migration.query('DELETE FROM "Session" WHERE "userId" = $1', [reader.id]);
      await migration.query('DELETE FROM "EmailOwnershipChallenge" WHERE "userId" = $1', [reader.id]);
      await migration.query('DELETE FROM "NotificationPreference" WHERE "userId" = $1', [reader.id]);
      await migration.query('DELETE FROM "Profile" WHERE "userId" = $1', [reader.id]);
      await migration.query('DELETE FROM "User" WHERE id = $1', [reader.id]);
      await migration.query("COMMIT");
    } catch (error) { await migration.query("ROLLBACK"); throw error; }
    expect(await rows({ userId: reader.id })).toBe(0);
    expect(await rows({ userId: owner.id })).toBe(0);
  });

  it("limits save changes to 30 per 15 minutes per user", async () => {
    const owner = await user(), reader = await user(), id = await community(owner), postId = await post(owner, id);
    await resetBudget(reader);
    for (let index = 0; index < 30; index++) await save(reader, id, postId, index % 2 === 0);
    await denied(save(reader, id, postId), 429);
    await denied(save(reader, id, postId, false), 429);
  });
});
