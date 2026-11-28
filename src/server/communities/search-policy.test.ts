import { describe, expect, it } from "vitest";
import { communitySearchAnchor, communitySearchCursor, communitySearchInput } from "./search-policy";

const key = "a".repeat(64), user = "00000000-0000-4000-8000-000000000001", id = "00000000-0000-4000-8000-000000000002";
const input = (q: string) => communitySearchInput(new URLSearchParams({ q }));

describe("community search input and cursor", () => {
  it("normalizes Arabic marks, tatweel and Latin case into unique terms", () => {
    expect(input("  ه\u064eن\u0652\u0640د\u064eسة   CE101 ce101 ").terms).toEqual(["هندسة", "ce101"]);
    expect(input("C++ 50%").terms).toEqual(["c++", "50%"]);
  });
  it.each(["", " ", "a", "% _", "\u0640\u064e", "word\nword", "ab\u202ecd", "a ".repeat(9), "x".repeat(81), "\u{1F600}".repeat(81)])("rejects invalid or unbounded input %j", q => {
    expect(() => input(q)).toThrow();
  });
  it("accepts exactly 80 code points, and refuses unknown, repeated or malformed parameters", () => {
    expect(input("\u00e9".repeat(80)).query).toHaveLength(80);
    for (const parameters of ["q=test&q=other", "q=test&community=x", "q=test&tab=communities", "q=test&after=bad", `q=test&after=${id}`]) {
      expect(() => communitySearchInput(new URLSearchParams(parameters))).toThrow();
    }
  });
  it("binds cursors to the viewer, the normalized terms and the key", () => {
    const first = input("Study نص"), after = communitySearchCursor(id, first, user, key);
    expect(communitySearchAnchor({ ...first, after }, user, key)).toBe(id);
    expect(communitySearchAnchor({ ...input("study نص"), after }, user, key)).toBe(id);
    expect(() => communitySearchAnchor({ ...input("different"), after }, user, key)).toThrow();
    expect(() => communitySearchAnchor({ ...first, after }, id, key)).toThrow();
    expect(() => communitySearchAnchor({ ...first, after }, user, "b".repeat(64))).toThrow();
    expect(() => communitySearchAnchor({ ...first, after: `${id}.${"0".repeat(64)}` }, user, key)).toThrow();
    expect(communitySearchAnchor(first, user, key)).toBeUndefined();
  });
});
