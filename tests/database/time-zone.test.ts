import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { createLocalDatabase } from "../../src/server/database/client";
import { assertSessionTimeZone, createRuntimeDatabase, sessionNotUtc } from "../../src/server/database/runtime-client";
import { withSessionOptions } from "../../src/server/database/session-options";
import { assertDatabaseIdentity, databaseUrl, readManifest } from "../../tools/database/targets";

// P3-12, owner decision A4 (Stage 8): every database session the project
// opens is pinned to UTC through one helper (`withSessionOptions()`), and an
// operator's PGOPTIONS is kept, with the pin applied last. A non-UTC setting
// from outside the app is simulated with PGOPTIONS. (The test roles cannot
// change the database's own default; PostgreSQL applies a connection's
// startup options after database and role defaults, so the pin overrides
// those too.)
const manifest = readManifest(), name = process.env.M1B_TEST_DATABASE;
if (!manifest.databases.some((d) => d.name === name && d.kind === "test" && d.ready)) throw new Error("Owned time-zone test target required");
let migration: Client;
const otherZone = "America/New_York", previousOptions = process.env.PGOPTIONS;
// The operator's own setting, which the pin must keep.
const operatorOptions = `-c TimeZone=${otherZone} -c statement_timeout=4321`;
const instant = new Date("2026-07-01T12:34:56.789Z");
beforeAll(async () => {
  const url = databaseUrl(manifest, name!, "migration");
  await assertDatabaseIdentity(url, manifest, "migration");
  migration = new Client(withSessionOptions({ connectionString: url })); await migration.connect();
  process.env.PGOPTIONS = operatorOptions;
});
afterAll(async () => {
  if (previousOptions === undefined) delete process.env.PGOPTIONS; else process.env.PGOPTIONS = previousOptions;
  await migration?.end();
});
/** Epoch milliseconds as the database stores them, independent of any session zone. */
const storedMs = async (id: string) => Number((await migration.query<{ ms: string }>('SELECT (extract(epoch FROM "createdAt") * 1000)::bigint AS ms FROM "User" WHERE id = $1', [id])).rows[0].ms);
const userData = (id: string) => ({ id, email: `tz.${id}@university.test`, emailKey: `tz.${id}@university.test`, createdAt: instant, updatedAt: instant });
const settings = async (db: PrismaClient) => (await db.$queryRaw<{ zone: string; timeout: string }[]>`SELECT current_setting('TimeZone') AS zone, current_setting('statement_timeout') AS timeout`)[0];

describe("database session time zone", () => {
  it("the app's own client (the launcher's) runs in UTC, keeps the operator's other options and passes the launch check", async () => {
    // `tools/identity/server.mts` builds the app's client with createRuntimeDatabase() and
    // refuses to serve unless assertSessionTimeZone() passes on it.
    const app = createRuntimeDatabase(databaseUrl(manifest, name!, "runtime"));
    try {
      expect(await settings(app)).toEqual({ zone: "UTC", timeout: "4321ms" });
      await expect(assertSessionTimeZone(app)).resolves.toBeUndefined();
    } finally { await app.$disconnect(); }
  });

  it("keeps the database tests' client in UTC and times exact under a non-UTC outside setting", async () => {
    // A row stored before the app's client connects.
    const earlier = randomUUID();
    await migration.query('INSERT INTO "User" (id,email,"emailKey","createdAt","updatedAt") VALUES ($1,$2,$2,$3,$3)', [earlier, `tz.${earlier}@university.test`, instant]);
    const db = await createLocalDatabase(databaseUrl(manifest, name!, "runtime"));
    try {
      expect(await settings(db)).toEqual({ zone: "UTC", timeout: "4321ms" });
      // Stored before: reads back as the same instant.
      expect((await db.user.findUniqueOrThrow({ where: { id: earlier }, select: { createdAt: true } })).createdAt.toISOString()).toBe(instant.toISOString());
      // Written through the app's client: stored as the same instant and read back unchanged.
      const written = randomUUID();
      await db.user.create({ data: userData(written) });
      expect(await storedMs(written)).toBe(instant.getTime());
      expect((await db.user.findUniqueOrThrow({ where: { id: written }, select: { createdAt: true } })).createdAt.getTime()).toBe(instant.getTime());
    } finally { await db.$disconnect(); }
  });

  it("pins plain pg connections (tools, fixtures) the same way", async () => {
    const client = new Client(withSessionOptions({ connectionString: databaseUrl(manifest, name!, "runtime") }));
    await client.connect();
    try {
      const { rows } = await client.query<{ zone: string; timeout: string }>("SELECT current_setting('TimeZone') AS zone, current_setting('statement_timeout') AS timeout");
      expect(rows[0]).toEqual({ zone: "UTC", timeout: "4321ms" });
    } finally { await client.end(); }
  });

  it("control: without the pin the same setting reaches the session, shifts written times and fails the launch check", async () => {
    // Deliberately unpinned: the only connection in the repository built without withSessionOptions().
    const unpinned = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl(manifest, name!, "runtime"), max: 1 }), log: [] });
    try {
      expect((await settings(unpinned)).zone).toBe(otherZone);
      await expect(assertSessionTimeZone(unpinned)).rejects.toThrow(sessionNotUtc);
      const written = randomUUID();
      await unpinned.user.create({ data: userData(written) });
      expect(await storedMs(written)).not.toBe(instant.getTime());
    } finally { await unpinned.$disconnect(); }
  });
});
