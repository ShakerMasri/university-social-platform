import { describe, expect, it } from "vitest";
import type { PrismaClient } from "../../generated/prisma/client";
import { assertSessionTimeZone, sessionCheckFailed, sessionNotUtc } from "./runtime-client";

// Synthetic credentials only: what a driver error could carry.
const secretUrl = "postgresql://usp_runtime:synthetic-password-1234@127.0.0.1:55432/usp_db";
const answering = (result: () => Promise<unknown>) => ({ $queryRaw: () => result() }) as unknown as PrismaClient;
async function failure(database: PrismaClient) {
  try { await assertSessionTimeZone(database); } catch (error) { return error as Error; }
  throw new Error("Expected the session check to fail");
}

describe("the launcher's session time-zone check (owner decision A4)", () => {
  it("passes when the session runs in UTC", async () => {
    await expect(assertSessionTimeZone(answering(async () => [{ zone: "UTC" }]))).resolves.toBeUndefined();
  });

  it("replaces a driver error with a fixed text: no URL, role, password or original error anywhere", async () => {
    const original = new Error(`connect ECONNREFUSED while using ${secretUrl}`);
    const error = await failure(answering(async () => { throw original; }));
    expect(error.message).toBe(sessionCheckFailed);
    expect(error).not.toHaveProperty("cause");
    for (const text of [error.message, String(error.stack), JSON.stringify(error)]) {
      for (const secret of ["synthetic-password-1234", "postgresql://", "usp_runtime", "55432", "ECONNREFUSED"]) expect(text).not.toContain(secret);
    }
  });

  it("refuses another zone with a fixed text that does not repeat the zone", async () => {
    const error = await failure(answering(async () => [{ zone: "America/New_York" }]));
    expect(error.message).toBe(sessionNotUtc);
    expect(error.message).not.toContain("America");
    await expect(assertSessionTimeZone(answering(async () => []))).rejects.toThrow(sessionNotUtc);
  });
});
