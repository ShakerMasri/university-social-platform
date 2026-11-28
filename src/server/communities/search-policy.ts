import { timingSafeEqual } from "node:crypto";
import { keyedDigest } from "../identity/policy.ts";
import { normalizeArchiveText } from "../archive/normalize.ts";
import { communityId } from "./policy.ts";

/** Results per page on the search Communities tab. */
export const communitySearchPageSize = 20;
/** Names are at most 80 characters, so a longer query could never match one alone. */
export const communityQueryMaximum = 80;
export type CommunitySearchInput = { query: string; terms: string[]; after?: string };

/**
 * Validates a community search: `q` (2–80 characters, at most eight words,
 * no control or format characters) and an optional signed `after` cursor.
 * Terms use the archive's normalization, so Arabic marks and Latin case are
 * ignored the same way in both searches.
 */
export function communitySearchInput(parameters: URLSearchParams): CommunitySearchInput {
  const keys = [...parameters.keys()];
  if (keys.length > 2 || new Set(keys).size !== keys.length || keys.some(key => key !== "q" && key !== "after")) throw new Error("Invalid community search parameters");
  const raw = parameters.get("q") ?? "";
  if (Array.from(raw).length > communityQueryMaximum || /[\p{Cc}\p{Cf}]/u.test(raw)) throw new Error("Invalid community search query");
  const query = raw.trim().replace(/\s+/gu, " ");
  const words = normalizeArchiveText(query).split(" ").filter(Boolean), terms = [...new Set(words)];
  if (Array.from(query).length < 2 || words.length > 8 || !terms.length || !terms.every(term => /[\p{L}\p{N}]/u.test(term))) throw new Error("Invalid community search terms");
  const after = parameters.get("after");
  if (after !== null && !/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(after)) throw new Error("Invalid community search cursor");
  if (after) communityId(after.slice(0, 36));
  return { query, terms, ...(after === null ? {} : { after }) };
}

/** A next-page cursor bound to the viewer, the normalized terms and the server key. */
export function communitySearchCursor(id: string, input: CommunitySearchInput, userId: string, key: string) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("Community search signing unavailable");
  return `${id}.${keyedDigest(key, JSON.stringify(["community-search-v1", userId, input.terms, communityId(id)]))}`;
}

/** The community id a cursor points after, or undefined on the first page. Throws on any mismatch. */
export function communitySearchAnchor(input: CommunitySearchInput, userId: string, key: string) {
  if (!input.after) return undefined;
  const id = communityId(input.after.slice(0, 36)), expected = communitySearchCursor(id, input, userId, key);
  if (input.after.length !== expected.length || !timingSafeEqual(Buffer.from(input.after), Buffer.from(expected))) throw new Error("Community search cursor scope changed");
  return id;
}
