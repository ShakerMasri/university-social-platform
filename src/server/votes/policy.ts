export const voteRequestBytes = 1024;
export type VoteValue = -1 | 0 | 1;
// Public vote state (owner decision 2026-11-29): only the upvote total is
// shared. Downvotes are stored and counted on the server, but no response
// carries another user's downvote count or a net score it could be derived
// from. A user still learns their own vote through `value`.
export type VoteSummary = { upvotes: number; value: VoteValue; canVote: boolean };
const voteSummaryFields = new Set(["upvotes", "value", "canVote"]);

export function voteInput(value: Record<string, unknown>) {
  if (Object.keys(value).some(key => key !== "value") || ![-1, 0, 1].includes(value.value as number)) throw new Error("Invalid vote state");
  return { value: value.value as VoteValue };
}

// Parses a vote summary from page data or a vote route's `{ ok: true, ... }`
// reply. Any other field, such as `downvotes` or `score`, is rejected, so a
// server regression that sends them back fails loudly instead of showing them.
export function voteSummary(value: unknown): VoteSummary {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid vote response");
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !voteSummaryFields.has(key) && !(key === "ok" && row.ok === true)) ||
      typeof row.upvotes !== "number" || !Number.isSafeInteger(row.upvotes) || row.upvotes < 0 ||
      ![-1, 0, 1].includes(row.value as number) || typeof row.canVote !== "boolean") throw new Error("Invalid vote response");
  return { upvotes: row.upvotes, value: row.value as VoteValue, canVote: row.canVote };
}
