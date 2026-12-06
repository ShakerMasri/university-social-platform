import { describe, expect, it } from "vitest";
import { excerpt, serverExcerpt } from "./excerpt";

describe("post excerpt", () => {
  it("joins lines and spaces into one paragraph and keeps short text whole", () => {
    expect(excerpt("  First line\n\nسطر ثانٍ\t end  ")).toBe("First line سطر ثانٍ end");
  });
  it("cuts long text at a word boundary and marks it", () => {
    expect(excerpt("alpha beta gamma delta", 15)).toBe("alpha beta…");
  });
  it("never splits a character, even without spaces", () => {
    const result = excerpt("😀".repeat(20), 10);
    expect(Array.from(result)).toHaveLength(11);
    expect(result.endsWith("…")).toBe(true);
    expect(result).not.toMatch(/\uFFFD/u);
  });
  it("keeps an emoji sequence and an Arabic letter with its marks whole", () => {
    const family = "👩‍👩‍👧", marked = "شَدَّة";
    expect(excerpt(family.repeat(5), 3)).toBe(family.repeat(3) + "…");
    // Graphemes: شَ دَّ ة شَ دَّ — the fifth keeps both of its marks.
    expect(excerpt(marked + marked, 5)).toBe(marked + "شَدَّ" + "…");
  });
  it("marks an excerpt only when the server reports it cut, and flattens its lines", () => {
    expect(serverExcerpt("line one\n\nline two", false)).toBe("line one line two");
    // A complete 240-character text is never marked (review P3-2).
    expect(serverExcerpt("a".repeat(240), false)).toBe("a".repeat(240));
    expect(serverExcerpt("cut text", true)).toBe("cut text…");
    expect(serverExcerpt("cut text  ", true)).toBe("cut text…");
  });
});
