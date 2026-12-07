import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { createLocalDatabase } from "../../src/server/database/client";
import { normalizeEmail } from "../../src/server/database/validation";
import { confirmSignIn, logout, requestSignIn, updateOwnProfile } from "../../src/server/identity/service";
import { digest, newToken } from "../../src/server/identity/policy";
import { changeMembership, createCommunity, discoverCommunities, listMemberCommunities, listMemberships, readCommunity, readCommunitySummary } from "../../src/server/communities/service";
import { searchCommunities } from "../../src/server/communities/search";
import { communitySearchInput } from "../../src/server/communities/search-policy";
import { InputError } from "../../src/server/communities/http";
import { createPost } from "../../src/server/posts/service";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE, upgradeName = process.env.M3_UPGRADE_DATABASE;
for (const selected of [name, upgradeName]) if (!manifest.databases.some((d) => d.name === selected && d.kind === "test" && d.ready)) throw new Error("Owned community test targets required");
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
async function user(profile = true) {
  const email = `m3.${randomUUID()}@university.test`, browser = newToken(), ip = `198.51.100.${++sequence}`;
  let token = "";
  await requestSignIn(db, options, { email, browser, ip }, async (message) => { token = message.token; });
  const session = await confirmSignIn(db, options, { token, browser, ip });
  if (!session) throw new Error("Synthetic community identity failed");
  if (profile) await updateOwnProfile(db, session.token, "عضو Synthetic 😀");
  const record = await db.user.findUniqueOrThrow({ where: { emailKey: normalizeEmail(email).emailKey } });
  return { token: session.token, id: record.id };
}
const input = (visibility: "PUBLIC" | "PRIVATE" = "PRIVATE") => ({ name: "هندسة Computer 😀", description: "English / عربي\nSynthetic description", visibility });
const denied = (result: Promise<unknown>, status: number) => expect(result).rejects.toMatchObject({ status });
async function waiting(expected = 1) {
  for (let i = 0; i < 150; i++) {
    await migration.query("SELECT pg_stat_clear_snapshot()");
    const result = await migration.query<{ count: string }>("SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE a.datname = current_database() AND NOT l.granted AND l.locktype = 'advisory'");
    if (Number(result.rows[0].count) >= expected) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Expected a real community lock wait");
}
async function seedMembershipBudget(userId: string, count: number, owned = 0) {
  // Bulk synthetic boundary fixtures; other creators remain within their own 50 cap.
  const creatorIds = Array.from({ length: Math.ceil((count - owned) / 50) }, () => randomUUID());
  const ids = Array.from({ length: count }, () => randomUUID());
  const ownerIds = ids.map((_, index) => index < owned ? userId : creatorIds[Math.floor((index - owned) / 50)]);
  await migration.query("BEGIN");
  try {
    await migration.query('INSERT INTO "User" (id, email, "emailKey", "updatedAt", "emailVerifiedAt") SELECT id, \'cap.\' || id::text || \'@university.test\', \'cap.\' || id::text || \'@university.test\', now(), now() FROM unnest($1::uuid[]) AS id', [creatorIds]);
    await migration.query('INSERT INTO "Profile" ("userId", "displayName", "updatedAt") SELECT id, \'Synthetic cap creator\', now() FROM unnest($1::uuid[]) AS id', [creatorIds]);
    await migration.query('INSERT INTO "Community" (id, "ownerId", name, description, visibility) SELECT id, owner, \'Membership cap fixture\', \'\', \'PRIVATE\' FROM unnest($1::uuid[], $2::uuid[]) AS pair(id, owner)', [ids, ownerIds]);
    await migration.query('INSERT INTO "CommunityMembership" ("communityId", "userId", status) SELECT id, owner, \'MEMBER\' FROM unnest($1::uuid[], $2::uuid[]) AS pair(id, owner)', [ids, ownerIds]);
    await migration.query('INSERT INTO "CommunityMembership" ("communityId", "userId", status) SELECT id, $2::uuid, CASE WHEN ordinal % 2 = 0 THEN \'PENDING\' ELSE \'MEMBER\' END::"MembershipStatus" FROM unnest($1::uuid[]) WITH ORDINALITY AS fixture(id, ordinal)', [ids.slice(owned), userId]);
    await migration.query("COMMIT");
  } catch (error) { await migration.query("ROLLBACK"); throw error; }
}
const totals = () => Promise.all([db.community.count(), db.communityMembership.count()]);
describe("M3 real PostgreSQL persistence and authorization", () => {
  it("adds community tables without changing populated M2 identity, profile, challenge or session data", async () => {
    const url = databaseUrl(manifest, upgradeName!, "migration");
    await assertDatabaseIdentity(url, manifest, "migration");
    const client = new Client(withSessionOptions({ connectionString: url })); await client.connect();
    try {
      for (const file of ["20261009000000_m1b_foundation", "20261009010000_m1b_email_case_contract", "20261010000000_m2_identity"]) await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      const id = randomUUID();
      await client.query('INSERT INTO "User" (id, email, "emailKey", "updatedAt", "emailVerifiedAt") VALUES ($1, $2, $2, now(), now())', [id, "m3-prior@university.test"]);
      await client.query('INSERT INTO "Profile" ("userId", "displayName", "updatedAt") VALUES ($1, $2, now())', [id, "أحمد Alice"]);
      await client.query('INSERT INTO "EmailOwnershipChallenge" (id, "userId", "emailKey", "tokenDigest", "expiresAt") VALUES ($1, $2, $3, $4, now() + interval \'1 hour\')', [randomUUID(), id, "m3-prior@university.test", digest(newToken())]);
      await client.query('INSERT INTO "Session" (id, "userId", "tokenDigest", "expiresAt") VALUES ($1, $2, $3, now() + interval \'1 day\')', [randomUUID(), id, digest(newToken())]);
      const snapshot = async () => (await client.query('SELECT (SELECT json_agg(u) FROM "User" u) AS users, (SELECT json_agg(p) FROM "Profile" p) AS profiles, (SELECT json_agg(c) FROM "EmailOwnershipChallenge" c) AS challenges, (SELECT json_agg(s) FROM "Session" s) AS sessions')).rows;
      const before = await snapshot();
      await client.query(readFileSync("prisma/migrations/20261010010000_m3_communities/migration.sql", "utf8"));
      expect(await snapshot()).toEqual(before);
    } finally { await client.end(); }
  });
  it("atomically creates owner membership, preserves Unicode, enforces constraints and narrow runtime grants", async () => {
    const owner = await user(), { id } = await createCommunity(db, owner.token, input("PUBLIC"));
    expect(await readCommunity(db, owner.token, id)).toMatchObject({ name: input().name, isOwner: true, membership: "MEMBER" });
    expect(await db.communityMembership.count({ where: { communityId: id, userId: owner.id } })).toBe(1);
    await expect(db.communityMembership.create({ data: { communityId: id, userId: owner.id, status: "MEMBER" } })).rejects.toThrow();
    await expect(db.communityMembership.create({ data: { communityId: id, userId: randomUUID(), status: "MEMBER" } })).rejects.toThrow();
    await expect(db.community.create({ data: { ...input(), name: " ", ownerId: owner.id } })).rejects.toThrow();
    await expect(db.community.create({ data: { ...input(), ownerId: randomUUID() } })).rejects.toThrow();
    for (const sql of ['UPDATE "Community" SET "ownerId" = $1', 'DELETE FROM "Community" WHERE id = $1', 'UPDATE "CommunityMembership" SET "userId" = $1']) await expect(db.$executeRawUnsafe(sql, owner.id)).rejects.toThrow();
    // Fault after the parent insert must roll back both the community and owner membership.
    await migration.query('CREATE FUNCTION public.usp_m3_fail_member() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION \'synthetic failure\'; END $$');
    await migration.query('CREATE TRIGGER usp_m3_fail_member BEFORE INSERT ON "CommunityMembership" FOR EACH ROW EXECUTE FUNCTION public.usp_m3_fail_member()');
    const before = await db.community.count({ where: { ownerId: owner.id } });
    try { await expect(createCommunity(db, owner.token, input())).rejects.toThrow(); }
    finally { await migration.query('DROP TRIGGER usp_m3_fail_member ON "CommunityMembership"'); await migration.query('DROP FUNCTION public.usp_m3_fail_member()'); }
    expect(await db.community.count({ where: { ownerId: owner.id } })).toBe(before);
  });
  it("allows approved discovery metadata but denies private space and owner operations to non-members and members", async () => {
    const owner = await user(), member = await user(), outsider = await user();
    const { id } = await createCommunity(db, owner.token, input());
    // Other suites share this disposable database; the target can be beyond page one.
    let page = await discoverCommunities(db, outsider.token);
    let card = page.items.find(item => item.id === id);
    while (!card && page.next) {
      page = await discoverCommunities(db, outsider.token, page.next);
      card = page.items.find(item => item.id === id);
    }
    expect(card).toMatchObject({ id, name: input().name, description: input().description, isOwner: false, membership: null });
    expect(card).not.toHaveProperty("ownerId"); expect(card).not.toHaveProperty("memberships");
    await denied(readCommunity(db, outsider.token, id), 404);
    for (const person of [outsider, member]) {
      await denied(listMemberships(db, person.token, id), 403);
      await denied(changeMembership(db, person.token, id, { action: "approve", userId: member.id }), 403);
      await denied(changeMembership(db, person.token, id, { action: "remove", userId: owner.id }), 403);
    }
    await changeMembership(db, member.token, id, { action: "join" });
    await denied(readCommunity(db, member.token, id), 404);
    await changeMembership(db, owner.token, id, { action: "approve", userId: member.id });
    expect(await readCommunity(db, member.token, id)).toMatchObject({ membership: "MEMBER", isOwner: false });
    await denied(listMemberships(db, member.token, id), 403);
    for (const action of ["approve", "remove"]) await denied(changeMembership(db, member.token, id, { action, userId: outsider.id }), 403);
    const list = await listMemberships(db, owner.token, id);
    expect(list.items).toHaveLength(2); expect(JSON.stringify(list)).not.toContain("email");
    await denied(changeMembership(db, owner.token, id, { action: "approve", userId: outsider.id }), 404);
    await denied(changeMembership(db, owner.token, id, { action: "leave" }), 409);
    await denied(changeMembership(db, owner.token, id, { action: "remove", userId: owner.id }), 409);
    expect(() => changeMembership(db, member.token, id, { action: "leave", userId: owner.id })).toThrow("Self membership only");
  });
  it("keeps public joins and private requests unique under concurrency, preserves approvals, and permits rejoining after removal", async () => {
    const owner = await user(), member = await user();
    for (const visibility of ["PUBLIC", "PRIVATE"] as const) {
      const { id } = await createCommunity(db, owner.token, input(visibility));
      if (visibility === "PUBLIC") expect(await readCommunity(db, member.token, id)).toMatchObject({ membership: null });
      await Promise.all(Array.from({ length: 8 }, () => changeMembership(db, member.token, id, { action: "join" })));
      expect(await db.communityMembership.count({ where: { communityId: id, userId: member.id } })).toBe(1);
      if (visibility === "PRIVATE") {
        await Promise.all([changeMembership(db, owner.token, id, { action: "approve", userId: member.id }), changeMembership(db, member.token, id, { action: "join" })]);
      }
      expect(await readCommunity(db, member.token, id)).toMatchObject({ membership: "MEMBER" });
      await changeMembership(db, owner.token, id, { action: "remove", userId: member.id });
      if (visibility === "PRIVATE") await denied(readCommunity(db, member.token, id), 404);
      else expect(await readCommunity(db, member.token, id)).toMatchObject({ membership: null });
      await changeMembership(db, member.token, id, { action: "join" });
      expect((await db.communityMembership.findUniqueOrThrow({ where: { communityId_userId: { communityId: id, userId: member.id } } })).status).toBe(visibility === "PUBLIC" ? "MEMBER" : "PENDING");
      await Promise.all([changeMembership(db, member.token, id, { action: "leave" }), changeMembership(db, member.token, id, { action: "leave" })]);
      expect(await db.communityMembership.count({ where: { communityId: id, userId: member.id } })).toBe(0);
    }
  });
  it("lists only the viewer's own MEMBER communities, never pending ones, and follows approval, removal and leaving", async () => {
    const owner = await user(), member = await user(), stranger = await user();
    const privateSpace = await createCommunity(db, owner.token, input("PRIVATE")), publicSpace = await createCommunity(db, owner.token, input("PUBLIC"));
    const ids = (result: Awaited<ReturnType<typeof listMemberCommunities>>) => result.items.map((row) => row.id).sort();
    await changeMembership(db, member.token, publicSpace.id, { action: "join" });
    await changeMembership(db, member.token, privateSpace.id, { action: "join" }); // PENDING
    const mine = await listMemberCommunities(db, member.token);
    expect(mine.items).toEqual([{ id: publicSpace.id, name: input().name, visibility: "PUBLIC", isOwner: false }]);
    expect(Object.keys(mine)).toEqual(["items"]);
    expect(ids(await listMemberCommunities(db, owner.token))).toEqual([privateSpace.id, publicSpace.id].sort());
    expect((await listMemberCommunities(db, owner.token)).items.every((row) => row.isOwner)).toBe(true);
    expect((await listMemberCommunities(db, stranger.token)).items).toEqual([]);
    await changeMembership(db, owner.token, privateSpace.id, { action: "approve", userId: member.id });
    expect(ids(await listMemberCommunities(db, member.token))).toEqual([privateSpace.id, publicSpace.id].sort());
    await changeMembership(db, owner.token, privateSpace.id, { action: "remove", userId: member.id });
    await changeMembership(db, member.token, publicSpace.id, { action: "leave" });
    expect((await listMemberCommunities(db, member.token)).items).toEqual([]);
    await denied(listMemberCommunities(db, newToken()), 401);
    await logout(db, member.token);
    await denied(listMemberCommunities(db, member.token), 401);
  });

  it("lists every MEMBER community at the membership limit without the pending ones", async () => {
    const crowded = await user();
    await seedMembershipBudget(crowded.id, 500);
    const result = await listMemberCommunities(db, crowded.token);
    expect(result.items).toHaveLength(250); // the fixture alternates MEMBER and PENDING
    expect(result.items.every((row) => !row.isOwner)).toBe(true);
  });

  it("rechecks membership after a real lock wait, and rechecks session expiry before committing a waiting write", async () => {
    const owner = await user(), member = await user(), { id } = await createCommunity(db, owner.token, input());
    await changeMembership(db, member.token, id, { action: "join" });
    await changeMembership(db, owner.token, id, { action: "approve", userId: member.id });
    const locker = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await locker.connect();
    try {
      await locker.query("BEGIN"); await locker.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [id]);
      const reading = denied(readCommunity(db, member.token, id), 404);
      await waiting();
      await locker.query('DELETE FROM "CommunityMembership" WHERE "communityId" = $1 AND "userId" = $2', [id, member.id]);
      await locker.query("COMMIT"); await reading;
      await migration.query('UPDATE "Session" SET "expiresAt" = clock_timestamp() + interval \'1.5 seconds\' WHERE "tokenDigest" = $1', [digest(member.token)]);
      await locker.query("BEGIN"); await locker.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [id]);
      const joining = denied(changeMembership(db, member.token, id, { action: "join" }), 401);
      await waiting(); await new Promise((resolve) => setTimeout(resolve, 1600));
      await locker.query("COMMIT"); await joining;
      expect(await db.communityMembership.count({ where: { communityId: id, userId: member.id } })).toBe(0);
    } finally { await locker.query("ROLLBACK"); await locker.end(); }
  });
  it("rejects absent, unknown, revoked, unverified and incomplete-profile actors for protected community operations", async () => {
    const owner = await user(), incomplete = await user(false), pending = await user(), { id } = await createCommunity(db, owner.token, input());
    await denied(discoverCommunities(db, undefined), 401);
    await denied(createCommunity(db, newToken(), input()), 401);
    await denied(createCommunity(db, incomplete.token, input()), 403);
    expect((await discoverCommunities(db, incomplete.token)).canCreate).toBe(false);
    await changeMembership(db, incomplete.token, id, { action: "join" });
    await denied(readCommunity(db, incomplete.token, id), 404);
    await migration.query('UPDATE "User" SET "emailVerifiedAt" = NULL WHERE id = $1', [pending.id]);
    await denied(readCommunity(db, pending.token, id), 401);
    await logout(db, owner.token);
    await denied(listMemberships(db, owner.token, id), 401);
    await denied(changeMembership(db, owner.token, id, { action: "remove", userId: pending.id }), 401);
  });
  it("atomically rate-limits authenticated write attempts, including rejected owner operations", async () => {
    const owner = await user(), member = await user(), { id } = await createCommunity(db, owner.token, input());
    // Non-owner failures still consume a reservation, without changing membership.
    for (let i = 0; i < 30; i++) await denied(changeMembership(db, member.token, id, { action: "remove", userId: owner.id }), 403);
    await denied(changeMembership(db, member.token, id, { action: "join" }), 429);
    expect(await db.communityMembership.count({ where: { communityId: id, userId: member.id } })).toBe(0);
    const key = digest(`m3-community-write:${member.id}`);
    expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: key } })).hits).toBe(30);
    await migration.query('UPDATE "IdentityRateLimit" SET "startedAt" = now() - interval \'16 minutes\' WHERE "keyDigest" = $1', [key]);
    await changeMembership(db, member.token, id, { action: "join" });
    expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: key } })).hits).toBe(1);
  });
  for (const initial of [499, 500]) {
    it(`enforces the creation membership cap starting at ${initial}, with atomic rejection and a retained attempt reservation`, async () => {
      const creator = await user();
      await seedMembershipBudget(creator.id, initial);
      expect(await db.communityMembership.count({ where: { userId: creator.id } })).toBe(initial);
      if (initial === 499) {
        const { id } = await createCommunity(db, creator.token, input());
        expect(await readCommunity(db, creator.token, id)).toMatchObject({ isOwner: true, membership: "MEMBER" });
      }
      expect(await db.communityMembership.count({ where: { userId: creator.id } })).toBe(500);
      const before = await totals();
      await denied(createCommunity(db, creator.token, input()), 429);
      expect(await totals()).toEqual(before);
      expect(await db.communityMembership.count({ where: { userId: creator.id } })).toBe(500);
      expect(await db.community.count({ where: { ownerId: creator.id } })).toBe(initial === 499 ? 1 : 0);
      expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m3-community-write:${creator.id}`) } })).hits).toBe(initial === 499 ? 2 : 1);
    });
  }
  it("preserves the separate 50-owned-community cap below the membership cap", async () => {
    const creator = await user();
    await seedMembershipBudget(creator.id, 49, 49);
    await createCommunity(db, creator.token, input());
    const before = await totals();
    await denied(createCommunity(db, creator.token, input()), 429);
    expect(await totals()).toEqual(before);
    expect(await db.community.count({ where: { ownerId: creator.id } })).toBe(50);
    expect(await db.communityMembership.count({ where: { userId: creator.id } })).toBe(50);
  });
  for (const first of ["join", "create"] as const) {
    it(`serializes competing ${first}-first join/create writes from distinct sessions at membership 499`, async () => {
      const creator = await user(), targetOwner = await user();
      await seedMembershipBudget(creator.id, 499);
      const { id } = await createCommunity(db, targetOwner.token, input("PUBLIC"));
      const secondToken = newToken();
      await migration.query('INSERT INTO "Session" (id, "userId", "tokenDigest", "expiresAt") VALUES ($1, $2, $3, now() + interval \'1 day\')', [randomUUID(), creator.id, digest(secondToken)]);
      const locker = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await locker.connect();
      const outcomes: Promise<PromiseSettledResult<unknown>>[] = [];
      const write = (action: "join" | "create", token: string) => action === "join" ? changeMembership(db, token, id, { action }) : createCommunity(db, token, input());
      const capture = (result: Promise<unknown>) => Promise.allSettled([result]).then(([outcome]) => outcome);
      const before = await totals();
      try {
        await locker.query("BEGIN");
        await locker.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [`community-budget:${creator.id}`]);
        outcomes.push(capture(write(first, creator.token)));
        await waiting();
        outcomes.push(capture(write(first === "join" ? "create" : "join", secondToken)));
        await waiting(2); // Both writes reached the real shared per-user budget lock.
        await locker.query("COMMIT");
        const [winner, loser] = await Promise.all(outcomes);
        expect(winner.status).toBe("fulfilled");
        expect(loser).toMatchObject({ status: "rejected", reason: { status: 429 } });
        expect(await db.communityMembership.count({ where: { userId: creator.id } })).toBe(500);
        expect(await db.community.count({ where: { ownerId: creator.id } })).toBe(first === "create" ? 1 : 0);
        expect(await db.communityMembership.count({ where: { communityId: id, userId: creator.id } })).toBe(first === "join" ? 1 : 0);
        expect(await totals()).toEqual([before[0] + (first === "create" ? 1 : 0), before[1] + 1]);
        expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`m3-community-write:${creator.id}`) } })).hits).toBe(2);
      } finally { await locker.query("ROLLBACK"); await locker.end(); await Promise.all(outcomes); }
    });
  }
  it("lists Discover newest first with the id as the tie-break, follows its cursor, and refuses an unknown cursor", async () => {
    const viewer = await user();
    const older = await createCommunity(db, viewer.token, input("PUBLIC"));
    const newer = await createCommunity(db, viewer.token, input("PRIVATE"));
    // A synthetic twin created at exactly the same time: the larger id must come first.
    const twin = randomUUID();
    await migration.query('INSERT INTO "Community" (id, "ownerId", name, description, visibility, "createdAt") SELECT $1::uuid, "ownerId", name, description, visibility, "createdAt" FROM "Community" WHERE id = $2::uuid', [twin, newer.id]);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 4; page++) {
      const result = await discoverCommunities(db, viewer.token, cursor);
      seen.push(...result.items.map(item => item.id));
      if (!result.next || [older.id, newer.id, twin].every(id => seen.includes(id))) break;
      cursor = result.next;
    }
    expect(new Set(seen).size).toBe(seen.length);
    const rows = (await migration.query<{ id: string; at: number }>('SELECT id::text, extract(epoch FROM "createdAt")::float8 AS at FROM "Community" WHERE id = ANY($1::uuid[])', [seen])).rows;
    const at = new Map(rows.map(row => [row.id, Number(row.at)]));
    for (let index = 1; index < seen.length; index++) {
      const before = seen[index - 1], after = seen[index];
      expect(at.get(before)! > at.get(after)! || (at.get(before) === at.get(after) && before > after)).toBe(true);
    }
    const mine = seen.filter(id => [older.id, newer.id, twin].includes(id));
    expect(mine).toEqual([...[newer.id, twin].sort().reverse(), older.id]);
    await denied(discoverCommunities(db, viewer.token, randomUUID()), 404);
  });

  it("filters the owner's members view by status, and refuses it to members, requesters and outsiders", async () => {
    const owner = await user(), requester = await user(), member = await user(), outsider = await user(), rejected = await user();
    const { id } = await createCommunity(db, owner.token, input("PRIVATE"));
    await changeMembership(db, member.token, id, { action: "join" });
    await changeMembership(db, owner.token, id, { action: "approve", userId: member.id });
    await changeMembership(db, requester.token, id, { action: "join" });
    await changeMembership(db, rejected.token, id, { action: "join" });
    const pending = async () => (await listMemberships(db, owner.token, id, undefined, "PENDING")).items.map(row => row.userId).sort();
    expect(await pending()).toEqual([requester.id, rejected.id].sort());
    expect((await listMemberships(db, owner.token, id, undefined, "PENDING")).items.every(row => row.status === "PENDING")).toBe(true);
    expect((await listMemberships(db, owner.token, id, undefined, "MEMBER")).items.map(row => row.userId).sort()).toEqual([owner.id, member.id].sort());
    for (const person of [member, requester, outsider]) {
      for (const status of ["PENDING", "MEMBER"] as const) await denied(listMemberships(db, person.token, id, undefined, status), 403);
    }
    expect(() => listMemberships(db, owner.token, id, undefined, "OWNER" as never)).toThrow();
    await changeMembership(db, owner.token, id, { action: "approve", userId: requester.id });
    await changeMembership(db, owner.token, id, { action: "remove", userId: rejected.id });
    expect(await pending()).toEqual([]);
    expect((await listMemberships(db, owner.token, id, undefined, "MEMBER")).items.map(row => row.userId).sort()).toEqual([owner.id, member.id, requester.id].sort());
    await denied(listMemberships(db, newToken(), id, undefined, "PENDING"), 401);
  });

  it("searches communities with exactly Discover's projection, Arabic and Latin folding, and no post content", async () => {
    const owner = await user(), viewer = await user(), key = randomBytes(32).toString("hex");
    const marker = `zx${randomBytes(4).toString("hex")}`;
    const search = (q: string, token = viewer.token, after?: string) => searchCommunities(db, token, communitySearchInput(new URLSearchParams(after ? { q, after } : { q })), key);
    const arabic = await createCommunity(db, owner.token, { name: `\u0647\u064e\u0646\u0652\u0640\u062f\u064e\u0633\u0629 ${marker}`, description: "", visibility: "PUBLIC" });
    const hidden = await createCommunity(db, owner.token, { name: `Private ${marker}`, description: `Syllabus notes ${marker}`, visibility: "PRIVATE" });
    const latin = await createCommunity(db, owner.token, { name: `CE101 Data ${marker}`, description: "", visibility: "PUBLIC" });
    await createPost(db, owner.token, hidden.id, { requestId: randomUUID(), type: "DISCUSSION", title: `Only in a post ${marker}post`, body: `Private body ${marker}body` });
    const all = await search(marker);
    expect(all.items.map(item => item.id).sort()).toEqual([arabic.id, hidden.id, latin.id].sort());
    const allowed = ["description", "id", "isOwner", "membership", "name", "visibility"];
    expect(all.items.every(item => JSON.stringify(Object.keys(item).sort()) === JSON.stringify(allowed))).toBe(true);
    expect(all.items.find(item => item.id === hidden.id)).toMatchObject({ visibility: "PRIVATE", isOwner: false, membership: null, description: `Syllabus notes ${marker}` });
    expect((await search(`\u0647\u0646\u062f\u0633\u0629 ${marker}`)).items.map(item => item.id)).toEqual([arabic.id]);
    expect((await search(`ce101 ${marker.toUpperCase()}`)).items.map(item => item.id)).toEqual([latin.id]);
    expect((await search(`syllabus ${marker}`)).items.map(item => item.id)).toEqual([hidden.id]);
    // Post titles and bodies are never searched, even for a private community's owner.
    expect((await search(`${marker}post`, owner.token)).items).toEqual([]);
    expect((await search(`${marker}body`, owner.token)).items).toEqual([]);
    // Every result is a community Discover also lists to the same viewer.
    const discovered = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < 3 && !all.items.every(item => discovered.has(item.id)); page++) {
      const result = await discoverCommunities(db, viewer.token, cursor);
      result.items.forEach(item => discovered.add(item.id));
      if (!result.next) break;
      cursor = result.next;
    }
    expect(all.items.every(item => discovered.has(item.id))).toBe(true);
    // The viewer's own membership follows request, approval and removal.
    await changeMembership(db, viewer.token, hidden.id, { action: "join" });
    expect((await search(`syllabus ${marker}`)).items[0].membership).toBe("PENDING");
    await changeMembership(db, owner.token, hidden.id, { action: "approve", userId: viewer.id });
    expect((await search(`syllabus ${marker}`)).items[0].membership).toBe("MEMBER");
    await changeMembership(db, owner.token, hidden.id, { action: "remove", userId: viewer.id });
    expect((await search(`syllabus ${marker}`)).items[0].membership).toBe(null);
    expect((await search(`syllabus ${marker}`, owner.token)).items[0]).toMatchObject({ isOwner: true, membership: "MEMBER" });
    await denied(search(marker, newToken()), 401);
  });

  it("pages community search by name with a cursor bound to the viewer and the terms", async () => {
    const owner = await user(), viewer = await user(), other = await user(), key = randomBytes(32).toString("hex");
    const marker = `pg${randomBytes(4).toString("hex")}`;
    const search = (q: string, token = viewer.token, after?: string) => searchCommunities(db, token, communitySearchInput(new URLSearchParams(after ? { q, after } : { q })), key);
    const ids = Array.from({ length: 25 }, () => randomUUID());
    await migration.query('INSERT INTO "Community" (id, "ownerId", name, description, visibility) SELECT id, $2::uuid, \'Page \' || $3 || \' \' || lpad(ordinal::text, 2, \'0\'), \'\', \'PUBLIC\' FROM unnest($1::uuid[]) WITH ORDINALITY AS fixture(id, ordinal)', [ids, owner.id, marker]);
    const first = await search(marker);
    expect(first.items).toHaveLength(20);
    expect(first.next).not.toBeNull();
    const second = await search(marker, viewer.token, first.next!);
    expect(second.items).toHaveLength(5);
    expect(second.next).toBeNull();
    const names = [...first.items, ...second.items].map(item => item.name);
    expect(names).toEqual(Array.from({ length: 25 }, (_, index) => `Page ${marker} ${String(index + 1).padStart(2, "0")}`));
    expect(new Set([...first.items, ...second.items].map(item => item.id))).toEqual(new Set(ids));
    const tampered = `${first.next!.slice(0, -1)}${first.next!.endsWith("0") ? "1" : "0"}`;
    await expect(search(marker, viewer.token, tampered)).rejects.toBeInstanceOf(InputError);
    await expect(search(marker, other.token, first.next!)).rejects.toBeInstanceOf(InputError);
    await expect(search(`${marker} page`, viewer.token, first.next!)).rejects.toBeInstanceOf(InputError);
    await expect(searchCommunities(db, viewer.token, communitySearchInput(new URLSearchParams({ q: marker, after: first.next! })), randomBytes(32).toString("hex"))).rejects.toBeInstanceOf(InputError);
  });

  it("limits community search to its own durable budget of 30 attempts per 15 minutes", async () => {
    const viewer = await user(), key = randomBytes(32).toString("hex");
    const input = communitySearchInput(new URLSearchParams({ q: `budget${randomBytes(4).toString("hex")}` }));
    for (let attempt = 0; attempt < 30; attempt++) await searchCommunities(db, viewer.token, input, key);
    await denied(searchCommunities(db, viewer.token, input, key), 429);
    expect((await db.identityRateLimit.findUniqueOrThrow({ where: { keyDigest: digest(`community-search:${viewer.id}`) } })).hits).toBe(30);
    // Other budgets are separate: Discover still works.
    expect((await discoverCommunities(db, viewer.token)).items.length).toBeGreaterThan(0);
  });
  it("reads one community's Discover summary for any signed-in user, and nothing for a missing one", async () => {
    const owner = await user(), outsider = await user();
    const { id } = await createCommunity(db, owner.token, input("PRIVATE"));
    const summary = await readCommunitySummary(db, outsider.token, id);
    expect(summary).toEqual({ id, name: input().name, description: input().description, visibility: "PRIVATE", isOwner: false, membership: null });
    await changeMembership(db, outsider.token, id, { action: "join" });
    expect((await readCommunitySummary(db, outsider.token, id))?.membership).toBe("PENDING");
    expect((await readCommunitySummary(db, owner.token, id))).toMatchObject({ isOwner: true, membership: "MEMBER" });
    expect(await readCommunitySummary(db, outsider.token, randomUUID())).toBeNull();
    // Signed out (no cookie) and an unknown session both get nothing.
    await denied(readCommunitySummary(db, undefined, id), 401);
    await denied(readCommunitySummary(db, newToken(), id), 401);
    // Exactly the item Discover lists for the same viewer.
    const page = await discoverCommunities(db, outsider.token);
    expect(page.items.find(item => item.id === id)).toEqual(await readCommunitySummary(db, outsider.token, id));
    // The full read is still refused to the requester.
    await denied(readCommunity(db, outsider.token, id), 404);
  });

  it("gives up a community search after its 3-second statement timeout instead of waiting on a lock", async () => {
    const viewer = await user(), key = randomBytes(32).toString("hex");
    const locker = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "migration") })); await locker.connect();
    try {
      await locker.query("BEGIN");
      await locker.query('LOCK TABLE "Community" IN ACCESS EXCLUSIVE MODE');
      const started = Date.now();
      const outcome = await Promise.allSettled([searchCommunities(db, viewer.token, communitySearchInput(new URLSearchParams({ q: "anything" })), key)]);
      const elapsed = Date.now() - started;
      expect(outcome[0].status).toBe("rejected");
      expect(elapsed).toBeGreaterThanOrEqual(2500);
      expect(elapsed).toBeLessThan(8000);
    } finally { await locker.query("ROLLBACK"); await locker.end(); }
    // Without the lock the same kind of search works.
    await expect(searchCommunities(db, viewer.token, communitySearchInput(new URLSearchParams({ q: `timeout${randomBytes(4).toString("hex")}` })), key)).resolves.toMatchObject({ items: [] });
  });
});
