import { describe, expect, it } from "vitest";
import { voteInput, voteSummary } from "./policy";

describe("vote boundary", () => {
  it("accepts only an explicit signed desired state without client authority", () => {
    for (const value of [-1, 0, 1]) expect(voteInput({ value })).toEqual({ value });
    for (const value of [{}, { active: true }, { value: true }, { value: "1" }, { value: 2 }, { value: 0.5 }, { value: NaN },
      { value: null }, { value: 1, userId: "forged" }, { value: 1, score: 99 }, { value: 0, postId: "other" }]) expect(() => voteInput(value)).toThrow();
  });
  it("rejects malformed confirmation data instead of claiming success", () => {
    expect(voteSummary({ upvotes: 1, value: -1, canVote: true })).toEqual({ upvotes: 1, value: -1, canVote: true });
    // A vote route's reply carries `ok: true` alongside the summary.
    expect(voteSummary({ ok: true, upvotes: 0, value: 0, canVote: false })).toEqual({ upvotes: 0, value: 0, canVote: false });
    for (const value of [null, [], {}, "1", { upvotes: 1, value: 2, canVote: true }, { upvotes: 1, value: 1 }, { value: 0, canVote: true }]) expect(() => voteSummary(value)).toThrow();
    const valid = { upvotes: 2, value: 0, canVote: true };
    for (const fields of [{ upvotes: -1 }, { upvotes: 1.5 }, { upvotes: "2" }, { upvotes: null }, { upvotes: Number.MAX_SAFE_INTEGER + 1 },
      { value: 2 }, { value: "1" }, { value: null }, { canVote: "yes" }, { ok: false }, { ok: "true" }]) {
      expect(() => voteSummary({ ...valid, ...fields })).toThrow();
    }
  });
  it("rejects other users' downvote totals and the net score (owner decision 2026-11-29)", () => {
    const valid = { upvotes: 2, value: 0, canVote: true };
    for (const fields of [{ downvotes: 0 }, { downvotes: 3 }, { score: 2 }, { score: -1 }, { downvotes: 1, score: 1 }, { voters: [] }]) {
      expect(() => voteSummary({ ...valid, ...fields })).toThrow();
      expect(() => voteSummary({ ok: true, ...valid, ...fields })).toThrow();
    }
  });
});
