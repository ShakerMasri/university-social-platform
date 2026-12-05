import { describe, expect, it } from "vitest";
import { archiveAnchor, archiveCursor, archiveExcerpt, archiveExcerptLimit, archiveInput, normalizeArchiveText } from "./policy";
const key = "a".repeat(64), user = "00000000-0000-4000-8000-000000000001", id = "00000000-0000-4000-8000-000000000002";
const input = (q: string) => archiveInput(new URLSearchParams({ q }));
describe("archive query and cursor contracts", () => {
  it("normalizes common Arabic marks and Latin case while preserving hamza distinctions and literal punctuation", () => {
    expect(normalizeArchiveText("CE101 قَـوَاعِد أ إ آ ة ى C++ 50% a_b")).toBe("ce101 قواعد أ إ آ ة ى c++ 50% a_b");
    expect(input("  CE101   مؤشرات ").terms).toEqual(["ce101", "مؤشرات"]);
    expect(input("select' 50% a_b \\path").terms).toEqual(["select'", "50%", "a_b", "\\path"]);
  });
  it.each(["", " ", "a", "% _", "ـَ", "word\nword", "ab\u202ecd", "a ".repeat(9), "😀".repeat(201), "x".repeat(201)])("rejects invalid or unbounded input %j", q => {
    expect(() => input(q)).toThrow();
  });
  it("bounds code points and query/filter keys rather than silently broadening search", () => {
    expect(input("é".repeat(200)).query.length).toBe(200);
    for (const parameters of ["q=test&q=other", "q=test&foo=1", "q=test&type=ADMIN", "q=test&community=all", "q=test&after=bad", "q=test&type="]) expect(() => archiveInput(new URLSearchParams(parameters))).toThrow();
  });
  it("binds signed cursors to the authenticated viewer, normalized query, filters and key", () => {
    const first = input("Study نص"), after = archiveCursor(id, first, user, key);
    expect(archiveAnchor({ ...first, after }, user, key)).toBe(id);
    expect(archiveAnchor({ ...input("study نص"), after }, user, key)).toBe(id);
    for (const changed of [input("different"), { ...first, communityId: id }, { ...first, type: "QUESTION" as const }]) expect(() => archiveAnchor({ ...changed, after }, user, key)).toThrow();
    expect(() => archiveAnchor({ ...first, after }, id, key)).toThrow();
    expect(() => archiveAnchor({ ...first, after }, user, "b".repeat(64))).toThrow();
    expect(() => archiveAnchor({ ...first, after: `${id}.${"0".repeat(64)}` }, user, key)).toThrow();
  });
});
describe("archive excerpt cut", () => {
  it("keeps text up to the limit whole and unmarked, and cuts one more character", () => {
    expect(archiveExcerptLimit).toBe(240);
    expect(archiveExcerpt("a".repeat(240))).toEqual({ excerpt: "a".repeat(240), excerptCut: false });
    expect(archiveExcerpt("a".repeat(241))).toEqual({ excerpt: "a".repeat(240), excerptCut: true });
  });
  it("never splits an Arabic letter from its marks or an emoji sequence at the limit", () => {
    const marked = "شَدَّة"; // ش + fatha, د + shadda + fatha, ة: 6 code points, 3 characters
    // A code-point cut at 240 would keep the letter and drop its mark.
    const text = "a".repeat(239) + marked;
    expect(archiveExcerpt(text)).toEqual({ excerpt: "a".repeat(239), excerptCut: true });
    const family = "👩‍👩‍👧"; // 5 code points with joiners
    const { excerpt } = archiveExcerpt("b".repeat(238) + family + "c"); // a code-point cut would end on a joiner
    expect(excerpt).toBe("b".repeat(238));
    expect(excerpt).not.toMatch(/\u200d$/u);
  });
  it("counts code points as PostgreSQL left() does, and falls back for one oversized character", () => {
    expect(archiveExcerpt("😀".repeat(240)).excerptCut).toBe(false);
    expect(Array.from(archiveExcerpt("😀".repeat(241)).excerpt)).toHaveLength(240);
    const oversized = "e" + "\u0301".repeat(300);
    expect(Array.from(archiveExcerpt(oversized).excerpt)).toHaveLength(240);
  });
});
