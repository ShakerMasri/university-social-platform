import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { withSessionOptions } from "../../src/server/database/session-options";
import { createLocalDatabase } from "../../src/server/database/client";
import { normalizeEmail } from "../../src/server/database/validation";
import { confirmSignIn, requestSignIn, updateOwnProfile } from "../../src/server/identity/service";
import { newToken } from "../../src/server/identity/policy";
import { createCommunity, discoverCommunities, readCommunity } from "../../src/server/communities/service";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

// Stage 8, owner decision A3: a retry key for creating a community, so a
// retried create after a lost response returns the first community.
const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE, upgrade = process.env.M7_COMMUNITY_KEY_UPGRADE_DATABASE;
for (const selected of [name, upgrade]) if (!manifest.databases.some((d) => d.name === selected && d.kind === "test" && d.ready)) throw new Error("Owned community retry-key test targets required");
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
  const email = `a3.${randomUUID()}@university.test`, browser = newToken(), ip = `198.51.103.${++sequence % 250}`;
  let token = "";
  await requestSignIn(db, options, { email, browser, ip }, async (message) => { token = message.token; });
  const session = await confirmSignIn(db, options, { token, browser, ip });
  if (!session) throw new Error("Synthetic retry-key identity failed");
  await updateOwnProfile(db, session.token, "منشئ Creator");
  const record = await db.user.findUniqueOrThrow({ where: { emailKey: normalizeEmail(email).emailKey } });
  return { token: session.token, id: record.id };
}
const draft = (requestId?: string, communityName = "Retry مجتمع") =>
  ({ ...(requestId ? { requestId } : {}), name: communityName, description: "Synthetic", visibility: "PUBLIC" as const });
const owned = async (actor: Actor) => (await migration.query<{ count: number }>('SELECT count(*)::int AS count FROM "Community" WHERE "ownerId" = $1', [actor.id])).rows[0].count;
const memberships = async (id: string) => (await migration.query<{ count: number }>('SELECT count(*)::int AS count FROM "CommunityMembership" WHERE "communityId" = $1', [id])).rows[0].count;

describe("community create retry key", () => {
  it("adds only a nullable key column: every existing row reads back unchanged, with no key", async () => {
    const url = databaseUrl(manifest, upgrade!, "migration"); await assertDatabaseIdentity(url, manifest, "migration");
    const client = new Client(withSessionOptions({ connectionString: url })); await client.connect();
    try {
      const version = "20261207000000_m7_community_submission_key";
      for (const file of readdirSync("prisma/migrations").filter(file => /^\d/.test(file) && file < version).sort()) await client.query(readFileSync(`prisma/migrations/${file}/migration.sql`, "utf8"));
      const owner = randomUUID(), ids = [randomUUID(), randomUUID()];
      await client.query('INSERT INTO "User" (id,email,"emailKey","updatedAt") VALUES ($1,\'a3-old@university.test\',\'a3-old@university.test\',now())', [owner]);
      for (const [index, id] of ids.entries()) {
        await client.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility,"createdAt") VALUES ($1,$2,$3,\'History تاريخ\',$4,now()-($5::int*interval \'1 day\'))', [id, owner, `Existing ${index} مجتمع`, index ? "PRIVATE" : "PUBLIC", index]);
        await client.query('INSERT INTO "CommunityMembership" ("communityId","userId",status) VALUES ($1,$2,\'MEMBER\')', [id, owner]);
      }
      const snapshot = async () => (await client.query(`SELECT
        (SELECT jsonb_agg(to_jsonb(c) - 'submissionKey' ORDER BY c.id) FROM "Community" c) AS communities,
        (SELECT jsonb_agg(m ORDER BY m."communityId") FROM "CommunityMembership" m) AS memberships`)).rows[0];
      const before = await snapshot();
      await client.query(readFileSync(`prisma/migrations/${version}/migration.sql`, "utf8"));
      expect(await snapshot()).toEqual(before);
      expect((await client.query('SELECT count(*)::int AS count FROM "Community" WHERE "submissionKey" IS NOT NULL')).rows[0].count).toBe(0);
      // The format check and the unique index exist.
      await expect(client.query('UPDATE "Community" SET "submissionKey" = \'not-a-digest\' WHERE id = $1', [ids[0]])).rejects.toThrow();
      const key = "a".repeat(64);
      await client.query('UPDATE "Community" SET "submissionKey" = $2 WHERE id = $1', [ids[0], key]);
      await expect(client.query('UPDATE "Community" SET "submissionKey" = $2 WHERE id = $1', [ids[1], key])).rejects.toThrow();
    } finally { await client.end(); }
  });

  it("a retried create with the same key returns the first community, without a second row or membership", async () => {
    const owner = await user(), requestId = randomUUID();
    const first = await createCommunity(db, owner.token, draft(requestId));
    const again = await createCommunity(db, owner.token, draft(requestId.toUpperCase()));
    expect(again).toEqual(first);
    expect(await owned(owner)).toBe(1);
    expect(await memberships(first.id)).toBe(1);
  });

  it("concurrent submits with one key create one community and both get its id", async () => {
    const owner = await user(), requestId = randomUUID();
    const results = await Promise.all([0, 1, 2].map(() => createCommunity(db, owner.token, draft(requestId))));
    expect(new Set(results.map(result => result.id)).size).toBe(1);
    expect(await owned(owner)).toBe(1);
  });

  it("another user's identical key creates that user's own community and never returns the first", async () => {
    const owner = await user(), other = await user(), requestId = randomUUID();
    const first = await createCommunity(db, owner.token, draft(requestId));
    const second = await createCommunity(db, other.token, draft(requestId));
    expect(second.id).not.toBe(first.id);
    expect(await readCommunity(db, other.token, second.id)).toMatchObject({ isOwner: true });
    expect(await owned(owner)).toBe(1);
    expect(await owned(other)).toBe(1);
  });

  it("the same key with other details is a conflict (409) and creates nothing", async () => {
    const owner = await user(), requestId = randomUUID();
    await createCommunity(db, owner.token, draft(requestId));
    for (const changed of [draft(requestId, "Edited مجتمع"), { ...draft(requestId), description: "Other" }, { ...draft(requestId), visibility: "PRIVATE" as const }]) {
      await expect(createCommunity(db, owner.token, changed)).rejects.toMatchObject({ status: 409 });
    }
    expect(await owned(owner)).toBe(1);
  });

  it("without a key each create is new, and keyed rows store only an opaque digest", async () => {
    const owner = await user(), requestId = randomUUID();
    await createCommunity(db, owner.token, draft()); await createCommunity(db, owner.token, draft());
    expect(await owned(owner)).toBe(2);
    const { id } = await createCommunity(db, owner.token, draft(requestId));
    const [row] = (await migration.query<{ submissionKey: string }>('SELECT "submissionKey" FROM "Community" WHERE id = $1', [id])).rows;
    expect(row.submissionKey).toMatch(/^[0-9a-f]{64}$/);
    expect(row.submissionKey).not.toContain(requestId.replaceAll("-", ""));
    // Never part of what the API returns.
    expect(JSON.stringify(await readCommunity(db, owner.token, id))).not.toContain(row.submissionKey);
    expect(JSON.stringify(await discoverCommunities(db, owner.token))).not.toContain(row.submissionKey);
  });

  it("a retry of a saved create is not refused by the 50-community cap it already counts toward", async () => {
    const owner = await user(), requestId = randomUUID();
    await migration.query('INSERT INTO "Community" (id,"ownerId",name,description,visibility) SELECT gen_random_uuid(), $1, \'Cap fixture\', \'\', \'PUBLIC\' FROM generate_series(1, 49)', [owner.id]);
    const first = await createCommunity(db, owner.token, draft(requestId));
    expect(await owned(owner)).toBe(50);
    expect(await createCommunity(db, owner.token, draft(requestId))).toEqual(first);
    await expect(createCommunity(db, owner.token, draft(randomUUID()))).rejects.toMatchObject({ status: 429 });
  });
});
