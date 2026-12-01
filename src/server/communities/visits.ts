import "server-only";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { Locale } from "../../i18n/locales.ts";
import { sortByName } from "../../i18n/community-order.ts";
import { listReadTime } from "./clock.ts";
import { authorized, CommunityError, memberCommunityRows, reserveAttempt, withCommunityPostAccess } from "./service.ts";
import { databaseTime, navCommunityLimit, newPostCountLimit } from "./policy.ts";

/**
 * "N new" counts per community (plan C4, owner decisions 2026-11-27 to
 * 2026-11-29).
 *
 * A CommunityVisit row records when a current member last opened a community.
 * It is used only for that member's own counts: no function here returns the
 * stored time, and nothing else reads the table. Every time here comes from
 * the database clock, the clock post times use, so app servers' clocks never
 * matter (owner, 2026-11-29). Rows are written only for
 * current members, deleted when the membership ends (service.endMembership),
 * and deleted with the user or the community (foreign key cascade).
 */

type Transaction = Prisma.TransactionClient;

/**
 * Marking has its own budget, at the shared limit of 30 per 15 minutes (owner
 * 2026-11-29: the database caps every counter at 30, and that backstop stays).
 * Beyond it a mark fails quietly and the count stays until the window resets.
 */
export const communityViewedBudget = "community-viewed";

/**
 * Records that the viewer opened the community, as of `loadedAt`: the
 * database time the posts list they saw was read (owner, 2026-11-29). The
 * saved time is that, capped at the database's current time, and it only moves
 * forward, so a page restored from the browser's cache (Back) re-sending an
 * old time changes nothing, and posts made after it still count as new.
 *
 * Only a current member gets a row: a private community they cannot read is
 * 404, and a public community they have not joined (or only requested) is 403;
 * neither writes anything. Runs under the community's shared lock, so it
 * serializes with leaving and removal, which delete the row.
 *
 * Returns whether the saved time moved forward, and the database clock after
 * saving (`savedAt`): the tab hides counts read before it. Neither is the
 * stored visit time.
 */
export async function markCommunityViewed(db: PrismaClient, token: unknown, value: unknown, loadedAtValue: unknown) {
  const loadedAt = databaseTime(loadedAtValue);
  await reserveAttempt(db, token, communityViewedBudget);
  return withCommunityPostAccess(db, token, value, false, async (tx, community, userId, member) => {
    if (!member) throw new CommunityError(403);
    // Capped with the same clock as post and list times, under the same lock (clock.ts).
    const visitedAt = Math.min(loadedAt, await listReadTime(tx));
    // The first CTE reads the row as it was before this statement's upsert.
    const [row] = await tx.$queryRaw<{ advanced: boolean; savedAt: Date }[]>`
      WITH previous AS (
        SELECT "lastViewedAt" FROM "CommunityVisit" WHERE "userId" = ${userId}::uuid AND "communityId" = ${community.id}::uuid
      ), saved AS (
        INSERT INTO "CommunityVisit" ("userId", "communityId", "lastViewedAt")
        VALUES (${userId}::uuid, ${community.id}::uuid, to_timestamp(${visitedAt}::double precision / 1000))
        ON CONFLICT ("userId", "communityId") DO UPDATE
        SET "lastViewedAt" = GREATEST("CommunityVisit"."lastViewedAt", EXCLUDED."lastViewedAt")
        RETURNING "lastViewedAt"
      )
      SELECT (SELECT "lastViewedAt" FROM saved) IS DISTINCT FROM (SELECT "lastViewedAt" FROM previous) AS advanced,
        clock_timestamp() AS "savedAt"`;
    return { advanced: row.advanced, savedAt: row.savedAt.getTime() };
  }, undefined, false, false);
}

/**
 * New posts per community for the viewer, in one grouped statement however
 * many communities are asked for (owner A2). A community appears only while
 * the viewer is a MEMBER of it at read time; others are left out, so the
 * caller never learns anything about them. A post is new when someone else
 * wrote it after the later of the viewer's last visit and the start of the
 * current membership (posts from before a rejoin are never new; posts made
 * while a join request was pending are). Each count stops at
 * newPostCountLimit rows on the (communityId, createdAt, id) index.
 * When post deletion or removal is added, those posts must be excluded here
 * in the same change (owner rule, 2026-11-28).
 */
export async function countNewPosts(tx: Transaction, userId: string, communityIds: readonly string[]): Promise<Map<string, number>> {
  if (!communityIds.length) return new Map();
  const rows = await tx.$queryRaw<{ communityId: string; count: number }[]>`
    SELECT m."communityId"::text AS "communityId", recent.count
    FROM "CommunityMembership" m
    LEFT JOIN "CommunityVisit" v ON v."userId" = m."userId" AND v."communityId" = m."communityId"
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS count FROM (
        SELECT 1 FROM "Post" p
        WHERE p."communityId" = m."communityId"
          AND p."createdAt" > GREATEST(m."createdAt", v."lastViewedAt")
          AND p."authorId" IS DISTINCT FROM m."userId"
        LIMIT ${newPostCountLimit}
      ) capped
    ) recent
    WHERE m."userId" = ${userId}::uuid AND m.status = 'MEMBER'
      AND m."communityId" = ANY(${[...communityIds]}::uuid[])`;
  return new Map(rows.map(row => [row.communityId, row.count]));
}

/**
 * `countedAt`: the database clock (milliseconds) at the start of the read,
 * before the counts are taken. The tab compares it with the time a visit was
 * saved, so a count read before the viewer opened the community is never shown
 * again (review P2-1). It is the time of this read, not visit data.
 */
async function readTime(tx: Transaction) {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  return now.getTime();
}

/** The viewer's MEMBER communities with their counts (the Communities page). */
export function listMemberCommunitiesWithNewCounts(db: PrismaClient, token: unknown) {
  return authorized(db, token, async (tx, userId) => {
    const countedAt = await readTime(tx);
    const items = await memberCommunityRows(tx, userId);
    const counts = await countNewPosts(tx, userId, items.map(item => item.id));
    return { items: items.map(item => ({ ...item, newCount: counts.get(item.id) ?? 0 })), countedAt };
  });
}

/**
 * The navigation's "My communities": the viewer's own MEMBER communities in
 * alphabetical order for the page's language, the first navCommunityLimit
 * with their counts, and how many there are in all (for "See all"). Only the
 * viewer's own data; never pending requests.
 */
export function listNavCommunities(db: PrismaClient, token: unknown, locale: Locale) {
  return authorized(db, token, async (tx, userId) => {
    const countedAt = await readTime(tx);
    const all = await memberCommunityRows(tx, userId);
    const shown = sortByName(all, locale).slice(0, navCommunityLimit);
    const counts = await countNewPosts(tx, userId, shown.map(item => item.id));
    return {
      items: shown.map(({ id, name, visibility }) => ({ id, name, visibility, newCount: counts.get(id) ?? 0 })),
      total: all.length,
      countedAt,
    };
  });
}

export type NavCommunities = Awaited<ReturnType<typeof listNavCommunities>>;
