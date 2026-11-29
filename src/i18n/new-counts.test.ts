import { describe, expect, it } from "vitest";
import { formatNewCount, newCountBadge, newCountLabel } from "./new-counts";

describe("new post counts as shown", () => {
  it("shows nothing for zero, the number up to 99, then 99+", () => {
    expect(formatNewCount(0, "en")).toBe("");
    expect(formatNewCount(1, "en")).toBe("1");
    expect(formatNewCount(99, "en")).toBe("99");
    expect(formatNewCount(100, "en")).toBe("99+");
  });
  it("uses the locale's digits in Arabic", () => {
    expect(formatNewCount(3, "ar")).toBe((3).toLocaleString("ar"));
    expect(formatNewCount(100, "ar")).toBe(`${(99).toLocaleString("ar")}+`);
  });
  it("words the badge and the spoken text in both languages", () => {
    expect(newCountBadge(3, "en")).toBe("3 new");
    expect(newCountLabel(1, "en")).toBe("1 new post");
    expect(newCountLabel(2, "en")).toBe("2 new posts");
    expect(newCountLabel(100, "en")).toBe("99+ new posts");
    expect(newCountBadge(3, "ar")).toBe(`جديد: ${(3).toLocaleString("ar")}`);
    expect(newCountLabel(3, "ar")).toBe(`منشورات جديدة: ${(3).toLocaleString("ar")}`);
  });
});
