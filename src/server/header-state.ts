import "server-only";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { authorized, CommunityError } from "./communities/service.ts";
import { countUnreadNotificationsIn } from "./notifications/service.ts";
import { countUnread as countUnreadConversationsIn } from "./messaging/service.ts";
import { profileSuggestion } from "./profiles/policy.ts";

type Transaction = Prisma.TransactionClient;
/** Why a count is missing: refused by an access rule, or a failure to report. */
export type CountFailure = "refused" | "failed";
export type HeaderCount = { count: number } | { count: null; failure: CountFailure };

// A failing count must not take the rest of the header with it. A database
// error aborts the whole transaction, so each count runs inside a savepoint
// that is rolled back on failure; the transaction then continues.
export async function withSavepoint<T>(tx: Transaction, run: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  await tx.$executeRawUnsafe("SAVEPOINT header_count");
  try {
    const value = await run();
    await tx.$executeRawUnsafe("RELEASE SAVEPOINT header_count");
    return { ok: true, value };
  } catch (error) {
    await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT header_count");
    return { ok: false, error };
  }
}

// The notification count sets its own 4-second statement limit; the messages
// count gets 1.5 seconds. With the session checks this stays well inside the
// header's transaction limit, so one slow count is a missing count, never a
// missing header.
const messagesCountLimit = "1500";
export const headerTransactionTimeout = 10_000;
async function headerCount(tx: Transaction, run: () => Promise<number>): Promise<HeaderCount> {
  const result = await withSavepoint(tx, run);
  if (result.ok) return { count: result.value };
  return { count: null, failure: result.error instanceof CommunityError ? "refused" : "failed" };
}

/**
 * Everything the header shows about the signed-in visitor, in ONE transaction
 * (one pool connection per page): the display name, an opaque avatar seed, the
 * unread notification count and the unread conversation count. Never the email
 * or the user id. A 401 (no live session) throws like every authorized read.
 * Without a saved profile there is no messaging, so that count is 0.
 */
export function readHeaderState(db: PrismaClient, token: unknown) {
  return authorized(db, token, async (tx, userId) => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '4000', true)`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { profile: { select: { displayName: true } } } });
    const displayName = user.profile?.displayName ?? null;
    const notifications = await headerCount(tx, () => countUnreadNotificationsIn(tx, userId));
    const messages: HeaderCount = displayName === null ? { count: 0 } : await headerCount(tx, async () => {
      await tx.$queryRaw`SELECT set_config('statement_timeout', ${messagesCountLimit}, true)`;
      return countUnreadConversationsIn(tx, userId);
    });
    return { displayName, suggestion: profileSuggestion(userId), notifications, messages };
  }, false, { timeout: headerTransactionTimeout });
}
