import { communityId } from "../communities/policy.ts";

// Shared by the server and the browser (the reply and cursor checks), so this
// file imports nothing server-only. Signing lives in cursor.ts.

export const savedRequestBytes = 1024;
export const savedPageSize = 20;
/** Rate budgets (30 per 15 minutes per user each, like every user budget). */
export const savedWriteBudget = "m6-save-write";
export const savedReadBudget = "m6-saved-read";

/** The save route's body: exactly `{ "saved": true | false }`. */
export function savedInput(value: Record<string, unknown>) {
  if (Object.keys(value).some(key => key !== "saved") || typeof value.saved !== "boolean") throw new Error("Invalid save state");
  return { saved: value.saved };
}

/**
 * Parses the save route's `{ ok: true, saved }` reply. Any other field is
 * rejected, so a server regression that adds data fails loudly.
 */
export function savedReply(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid save response");
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => key !== "ok" && key !== "saved") || row.ok !== true || typeof row.saved !== "boolean") throw new Error("Invalid save response");
  return { saved: row.saved };
}

// Cursor: `<postId>.<saved time in ms>.<signature>`. It carries the last row's
// own sort key, so it keeps working after that row is unsaved, and it is
// signed for this viewer: another user's or an edited cursor is refused.
export const savedCursorPattern = /^[0-9a-f-]{36}\.\d{1,15}\.[0-9a-f]{64}$/;

export function savedListInput(parameters: URLSearchParams) {
  const keys = [...parameters.keys()];
  if (keys.length > 1 || keys.some(key => key !== "after")) throw new Error("Invalid saved parameters");
  const after = parameters.get("after");
  if (after === null) return undefined;
  if (!savedCursorPattern.test(after)) throw new Error("Invalid saved cursor");
  const [postId, time] = after.split(".");
  const savedAt = new Date(Number(time));
  if (!Number.isFinite(savedAt.getTime())) throw new Error("Invalid saved cursor");
  return { cursor: after, postId: communityId(postId), savedAt };
}
