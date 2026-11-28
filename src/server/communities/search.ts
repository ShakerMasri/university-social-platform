import "server-only";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { matchesSql, normalizedSql } from "../archive/search-sql.ts";
import { authorized, CommunityError, reserveAttempt } from "./service.ts";
import { InputError } from "./http.ts";
import { communitySearchAnchor, communitySearchCursor, communitySearchPageSize, type CommunitySearchInput } from "./search-policy.ts";

export type CommunitySearchItem = {
  id: string; name: string; description: string; visibility: "PUBLIC" | "PRIVATE";
  isOwner: boolean; membership: "PENDING" | "MEMBER" | null;
};
type Row = Omit<CommunitySearchItem, "membership"> & { membership: "PENDING" | "MEMBER" | null };

/**
 * Community search for the /search Communities tab (plan C1). It applies
 * exactly Discover's visibility (owner decision B4, 2026-11-28): every
 * community's name and description, with the viewer's own role and
 * membership, and nothing else: no posts, members, counts or owner ids.
 * Ordered by normalized name, then id; 20 per page with a signed cursor.
 */
export async function searchCommunities(db: PrismaClient, token: unknown, input: CommunitySearchInput, cursorKey: string) {
  await reserveAttempt(db, token, "community-search");
  return authorized(db, token, async (tx, userId) => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '3000', true)`;
    let after: string | undefined;
    try { after = communitySearchAnchor(input, userId, cursorKey); } catch { throw new InputError("Restart community search"); }
    const key = normalizedSql(Prisma.sql`c.name`);
    let boundary = Prisma.empty;
    if (after) {
      const [anchor] = await tx.$queryRaw<{ key: string }[]>(Prisma.sql`SELECT ${key} AS key FROM "Community" c WHERE c.id = ${after}::uuid`);
      if (!anchor) throw new CommunityError(404);
      boundary = Prisma.sql`AND (${key}, c.id) > (${anchor.key}, ${after}::uuid)`;
    }
    const rows = await tx.$queryRaw<Row[]>(Prisma.sql`SELECT c.id, c.name, c.description, c.visibility::text AS visibility,
      (c."ownerId" = ${userId}::uuid) AS "isOwner", m.status::text AS membership
      FROM "Community" c LEFT JOIN "CommunityMembership" m ON m."communityId" = c.id AND m."userId" = ${userId}::uuid
      WHERE ${matchesSql(Prisma.sql`c.name || ' ' || c.description`, input.terms)} ${boundary}
      ORDER BY ${key}, c.id LIMIT ${communitySearchPageSize + 1}`);
    const items: CommunitySearchItem[] = rows.slice(0, communitySearchPageSize);
    return { items, next: rows.length > communitySearchPageSize ? communitySearchCursor(items.at(-1)!.id, input, userId, cursorKey) : null };
  });
}
