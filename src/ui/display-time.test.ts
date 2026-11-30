import { describe, expect, it } from "vitest";
import { checkedDisplayTimeZone, defaultDisplayTimeZone, formatDateTime } from "./display-time";

describe("display time zone", () => {
  it("defaults to the campus time zone and accepts any IANA zone", () => {
    expect(defaultDisplayTimeZone).toBe("Asia/Hebron");
    for (const value of [undefined, "", "  "]) expect(checkedDisplayTimeZone(value)).toBe("Asia/Hebron");
    expect(checkedDisplayTimeZone("America/New_York")).toBe("America/New_York");
  });
  it("refuses an unknown zone instead of silently falling back", () => {
    for (const value of ["Mars/Base", "Asia/Hebron; DROP", "+99:00"]) expect(() => checkedDisplayTimeZone(value)).toThrow(/IANA/);
  });
  it("formats the same instant the same way wherever it runs", () => {
    const instant = new Date("2026-11-20T10:00:00Z");
    // Hebron is UTC+2 in November: 10:00 UTC is 12:00 on campus, in both languages.
    expect(formatDateTime(instant, "en", "Asia/Hebron")).toBe(new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Hebron" }).format(instant));
    expect(formatDateTime(instant, "en", "Asia/Hebron")).toMatch(/12:00/);
    expect(formatDateTime(instant, "en", "UTC")).toMatch(/10:00/);
    expect(formatDateTime(instant, "ar", "Asia/Hebron")).toBe(new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Hebron" }).format(instant));
  });
});
