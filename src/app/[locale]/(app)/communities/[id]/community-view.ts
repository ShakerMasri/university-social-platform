import { communityId } from "@/server/communities/policy";

type RawParams = Record<string, string | string[] | undefined>;

/** What a community URL asks for. Pure: the server checks access separately. */
export type CommunityView =
  | { kind: "invalid" }
  | { kind: "redirect" }
  | { kind: "posts"; postAfter?: string }
  | { kind: "members"; after?: string; requestsAfter?: string };

/**
 * Reads `/communities/[id]` query parameters. `?tab=members`, and the older
 * `?after=` (members paging) and `?requestsAfter=`, open the owner's members
 * view; otherwise the posts view, paged by `?postAfter=`. A repeated or
 * malformed id is invalid (404); an unknown tab redirects to the plain URL.
 */
export function readCommunityView(params: RawParams): CommunityView {
  const values: Record<string, string | undefined> = {};
  for (const key of ["tab", "after", "postAfter", "requestsAfter"]) {
    const value = params[key];
    if (Array.isArray(value)) return { kind: "invalid" };
    values[key] = value;
  }
  try {
    for (const key of ["after", "postAfter", "requestsAfter"]) if (values[key] !== undefined) communityId(values[key]);
  } catch { return { kind: "invalid" }; }
  if (values.tab !== undefined && values.tab !== "members") return { kind: "redirect" };
  if (values.tab === "members" || values.after !== undefined || values.requestsAfter !== undefined) {
    return { kind: "members", ...(values.after ? { after: values.after } : {}), ...(values.requestsAfter ? { requestsAfter: values.requestsAfter } : {}) };
  }
  return { kind: "posts", ...(values.postAfter ? { postAfter: values.postAfter } : {}) };
}
