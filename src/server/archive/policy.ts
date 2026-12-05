import { timingSafeEqual } from "node:crypto";
import { communityId } from "../communities/policy.ts";
import { postTypes, type PostType } from "../posts/policy.ts";
import { keyedDigest } from "../identity/policy.ts";
import { normalizeArchiveText } from "./normalize.ts";
export { normalizeArchiveText };

export const archivePageSize = 20;
export const archiveExcerptLimit = 240;
/**
 * Extra code points the query fetches past the limit, so the whole character
 * (grapheme) that crosses the limit is seen and the cut never splits it.
 */
export const archiveExcerptHeadroom = 32;
const excerptGraphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Cuts fetched text (at most limit + headroom code points, from PostgreSQL
 * left(), which counts code points) to at most `archiveExcerptLimit` code
 * points at a character boundary, so an Arabic letter keeps its marks and an
 * emoji sequence stays whole. `excerptCut` says whether anything was removed,
 * so the reader knows the excerpt is not the whole text.
 */
export function archiveExcerpt(fetched: string): { excerpt: string; excerptCut: boolean } {
  if (Array.from(fetched).length <= archiveExcerptLimit) return { excerpt: fetched, excerptCut: false };
  let excerpt = "", used = 0;
  for (const { segment } of excerptGraphemes.segment(fetched)) {
    const size = Array.from(segment).length;
    if (used + size > archiveExcerptLimit) break;
    excerpt += segment; used += size;
  }
  // A single character longer than the whole limit: fall back to a code-point cut.
  if (excerpt === "") excerpt = Array.from(fetched).slice(0, archiveExcerptLimit).join("");
  return { excerpt, excerptCut: true };
}
export type ArchiveInput = { query: string; terms: string[]; communityId?: string; type?: PostType; after?: string };
export function archiveInput(parameters: URLSearchParams): ArchiveInput {
  const keys = [...parameters.keys()];
  if (keys.length > 4 || new Set(keys).size !== keys.length || keys.some(key => !["q", "community", "type", "after"].includes(key))) throw new Error("Invalid archive parameters");
  const raw = parameters.get("q") ?? "";
  if (Array.from(raw).length > 200 || /[\p{Cc}\p{Cf}]/u.test(raw)) throw new Error("Invalid archive query");
  const query = raw.trim().replace(/\s+/gu, " ");
  const words = normalizeArchiveText(query).split(" ").filter(Boolean), terms = [...new Set(words)];
  if (Array.from(query).length < 2 || words.length > 8 || !terms.length || !terms.every(term => /[\p{L}\p{N}]/u.test(term))) throw new Error("Invalid archive terms");
  const community = parameters.get("community"), type = parameters.get("type"), after = parameters.get("after");
  if (type !== null && !postTypes.includes(type as PostType)) throw new Error("Invalid archive type");
  if (after !== null && !/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(after)) throw new Error("Invalid archive cursor");
  if (after) communityId(after.slice(0, 36));
  return { query, terms, ...(community === null ? {} : { communityId: communityId(community) }),
    ...(type === null ? {} : { type: type as PostType }), ...(after === null ? {} : { after }) };
}
export function archiveCursor(id: string, input: ArchiveInput, userId: string, key: string) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("Archive signing unavailable");
  const scope = JSON.stringify(["m4-archive-v1", userId, input.terms, input.communityId ?? null, input.type ?? null, communityId(id)]);
  return `${id}.${keyedDigest(key, scope)}`;
}
export function archiveAnchor(input: ArchiveInput, userId: string, key: string) {
  if (!input.after) return undefined;
  const id = communityId(input.after.slice(0, 36));
  const expected = archiveCursor(id, input, userId, key);
  if (input.after.length !== expected.length || !timingSafeEqual(Buffer.from(input.after), Buffer.from(expected))) throw new Error("Archive cursor scope changed");
  return id;
}
