import "server-only";
import type { Prisma } from "../../generated/prisma/client.ts";

type Transaction = Prisma.TransactionClient;

// One clock for "N new" (owner, 2026-12-01): post times, posts-list read times,
// visit times and join times all come from the database clock, read while the community
// lock is held, in whole milliseconds. Never the app server's clock (Prisma's
// @default(now()) is `new Date()` in the app), which can differ from the
// database's in a deployment.
//
// Why it is exact: posting holds the community's exclusive lock and a list
// read its shared lock, so they never overlap. A post gets the next whole
// millisecond after the clock (rounded up) and keeps the lock until the clock
// has reached it; a list read takes the clock rounded down. So a post the
// list showed is never later than the read time, and a post made after the
// read is always later, even within the same millisecond.

/**
 * Read time of a posts list, a visit cap or a join. Call under the community
 * lock (shared for reads, exclusive for a join). A post made before it is
 * never later than it; a post made after it is always later.
 */
export async function listReadTime(tx: Transaction) {
  const [{ ms }] = await tx.$queryRaw<{ ms: bigint }[]>`
    SELECT (extract(epoch FROM date_trunc('milliseconds', clock_timestamp())) * 1000)::bigint AS ms`;
  return Number(ms);
}

/**
 * Time for a new post, in epoch milliseconds. Call under the community's
 * exclusive lock, then waitForPostTime.
 */
export async function newPostTime(tx: Transaction) {
  const [{ ms }] = await tx.$queryRaw<{ ms: bigint }[]>`
    SELECT (extract(epoch FROM date_trunc('milliseconds', clock_timestamp()) + interval '1 millisecond') * 1000)::bigint AS ms`;
  return Number(ms);
}

/** Longest the post-time wait may last, in seconds (review P2-1). */
export const postTimeWaitLimitSeconds = 0.002;

/**
 * Keeps the lock until the database clock reaches the post's time: normally
 * under 1 ms. Capped at postTimeWaitLimitSeconds, because the clock can step
 * backwards (time sync, a resumed VM) and an uncapped sleep would then hold the
 * community's exclusive lock, and stall its readers, for the whole step. If
 * that happens, only that one post may show as new to someone who saw it.
 * Times travel as epoch milliseconds, never as Date values, so the session's
 * time zone cannot shift them.
 */
export async function waitForPostTime(tx: Transaction, atMs: number) {
  await tx.$queryRaw`SELECT pg_sleep(LEAST(${postTimeWaitLimitSeconds}::double precision,
    GREATEST(0, (${atMs}::bigint - extract(epoch FROM clock_timestamp()) * 1000) / 1000.0)))::text`;
}
