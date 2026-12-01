import { describe, expect, it } from "vitest";
import { postResponse } from "./content-data";

// The post card's Replies count comes from the server; a malformed value must
// fail loudly instead of showing a wrong number.
const valid = {
  id: "abcdef12-3456-4789-abcd-ef1234567890", communityId: "bbcdef12-3456-4789-abcd-ef1234567890", type: "QUESTION",
  title: "Title", body: "Body", resourceUrl: null, createdAt: "2026-11-20T10:00:00Z", authorName: null,
  vote: { upvotes: 0, value: 0, canVote: true }, commentCount: 3, communityPrivate: false, saved: false,
};

describe("post response boundary", () => {
  it("accepts a whole, non-negative comment count", () => {
    expect(postResponse(valid).commentCount).toBe(3);
    expect(postResponse({ ...valid, commentCount: 0 }).commentCount).toBe(0);
  });
  it("rejects a missing, negative, fractional, unsafe or non-number comment count", () => {
    const { commentCount: _omitted, ...missing } = valid;
    void _omitted;
    expect(() => postResponse(missing)).toThrow();
    for (const commentCount of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "3", null, NaN]) expect(() => postResponse({ ...valid, commentCount })).toThrow();
  });
  it("requires the community's visibility as a boolean, for the Share note", () => {
    expect(postResponse({ ...valid, communityPrivate: true }).communityPrivate).toBe(true);
    const { communityPrivate: _omitted, ...missing } = valid;
    void _omitted;
    expect(() => postResponse(missing)).toThrow();
    for (const communityPrivate of ["true", 1, null, "PRIVATE"]) expect(() => postResponse({ ...valid, communityPrivate })).toThrow();
  });
  it("requires the viewer's own saved state as a boolean, for the Save toggle", () => {
    expect(postResponse({ ...valid, saved: true }).saved).toBe(true);
    const { saved: _omitted, ...missing } = valid;
    void _omitted;
    expect(() => postResponse(missing)).toThrow();
    for (const saved of ["true", 1, null, "saved"]) expect(() => postResponse({ ...valid, saved })).toThrow();
  });
  it("rejects a post whose vote carries another user's downvote total or the net score", () => {
    for (const vote of [{ ...valid.vote, downvotes: 1 }, { ...valid.vote, score: -1 }]) expect(() => postResponse({ ...valid, vote })).toThrow();
  });
});
