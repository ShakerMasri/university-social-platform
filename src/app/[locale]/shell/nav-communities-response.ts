import { communityId, membershipLimit, navCommunityLimit, newPostCountLimit } from "@/server/communities/policy";

export type NavCommunity = { id: string; name: string; visibility: "PUBLIC" | "PRIVATE"; newCount: number };
/** `countedAt`: the server time the counts were read. */
export type NavCommunityList = { items: NavCommunity[]; total: number; countedAt: number };

/** Validates GET /api/communities/mine/new-counts before the navigation shows it. */
export function navCommunitiesResponse(value: unknown): NavCommunityList {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid communities");
  const page = value as Record<string, unknown>;
  if (page.ok !== true || !Array.isArray(page.items) || page.items.length > navCommunityLimit ||
    !Number.isSafeInteger(page.total) || (page.total as number) < page.items.length || (page.total as number) > membershipLimit ||
    !Number.isSafeInteger(page.countedAt) || (page.countedAt as number) <= 0) throw new Error("Invalid communities");
  const items = page.items.map((value: unknown): NavCommunity => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid community");
    const row = value as Record<string, unknown>;
    if (typeof row.name !== "string" || !row.name || Array.from(row.name).length > 80 ||
      (row.visibility !== "PUBLIC" && row.visibility !== "PRIVATE") ||
      !Number.isSafeInteger(row.newCount) || (row.newCount as number) < 0 || (row.newCount as number) > newPostCountLimit) throw new Error("Invalid community");
    return { id: communityId(row.id), name: row.name, visibility: row.visibility, newCount: row.newCount as number };
  });
  if (new Set(items.map(row => row.id)).size !== items.length) throw new Error("Duplicate community");
  return { items, total: page.total as number, countedAt: page.countedAt as number };
}
