import { describe, expect, it } from "vitest";
import { checkedDisplayTimeZone, defaultDisplayTimeZone, formatDate, formatDateTime } from "./display-time";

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
  it("formats a date with its year in the display zone, which can change the year", () => {
    // 23:30 UTC on New Year's Eve is already 1 January on campus (UTC+2).
    const instant = new Date("2024-12-31T23:30:00Z");
    expect(formatDate(instant, "en", "Asia/Hebron")).toBe("Jan 1, 2025");
    expect(formatDate(instant, "en", "UTC")).toBe("Dec 31, 2024");
    expect(formatDate(instant, "ar", "Asia/Hebron")).toBe(new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeZone: "Asia/Hebron" }).format(instant));
    expect(formatDate(instant, "en", "Asia/Hebron")).not.toMatch(/\d:\d\d/);
  });
});
