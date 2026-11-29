import { describe, expect, it } from "vitest";
import { navCommunitiesResponse } from "./nav-communities-response";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const item = (n: number, extra: Record<string, unknown> = {}) => ({ id: id(n), name: `Community ${n}`, visibility: "PUBLIC", newCount: 0, ...extra });

describe("navigation communities response", () => {
  it("accepts the server's list and total", () => {
    expect(navCommunitiesResponse({ ok: true, items: [item(1, { newCount: 100 }), item(2, { visibility: "PRIVATE" })], total: 12, countedAt: 1000 }))
      .toEqual({ items: [{ id: id(1), name: "Community 1", visibility: "PUBLIC", newCount: 100 }, { id: id(2), name: "Community 2", visibility: "PRIVATE", newCount: 0 }], total: 12, countedAt: 1000 });
  });
  it.each([
    ["not ok", { ok: false, items: [], total: 0, countedAt: 1 }],
    ["more than ten items", { ok: true, items: Array.from({ length: 11 }, (_, n) => item(n)), total: 11, countedAt: 1 }],
    ["a total below the items shown", { ok: true, items: [item(1)], total: 0, countedAt: 1 }],
    ["a total above the membership limit", { ok: true, items: [], total: 501, countedAt: 1 }],
    ["a count above the query cap", { ok: true, items: [item(1, { newCount: 101 })], total: 1, countedAt: 1 }],
    ["a negative count", { ok: true, items: [item(1, { newCount: -1 })], total: 1, countedAt: 1 }],
    ["a fractional count", { ok: true, items: [item(1, { newCount: 1.5 })], total: 1, countedAt: 1 }],
    ["an empty name", { ok: true, items: [item(1, { name: "" })], total: 1, countedAt: 1 }],
    ["a bad id", { ok: true, items: [item(1, { id: "x" })], total: 1, countedAt: 1 }],
    ["an unknown visibility", { ok: true, items: [item(1, { visibility: "HIDDEN" })], total: 1, countedAt: 1 }],
    ["a duplicate", { ok: true, items: [item(1), item(1)], total: 2, countedAt: 1 }],
    ["a missing read time", { ok: true, items: [], total: 0 }],
    ["a fractional read time", { ok: true, items: [], total: 0, countedAt: 1.5 }],
    ["an array", []],
  ])("refuses %s", (_name, value) => {
    expect(() => navCommunitiesResponse(value)).toThrow();
  });
});
