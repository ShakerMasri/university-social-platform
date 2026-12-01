import { describe, expect, it } from "vitest";
import { savedCursorPattern, savedInput, savedListInput, savedReply } from "./policy";
import { savedCursor, verifySavedCursor } from "./cursor";

const user = "11111111-2222-3333-4444-555555555555", other = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const post = "abcdef12-3456-4789-abcd-ef1234567890";
const key = "a".repeat(64), time = new Date("2026-11-17T08:30:00.123Z");
const query = (value: string) => new URLSearchParams(value);

describe("save input", () => {
  it("accepts exactly { saved: boolean }", () => {
    expect(savedInput({ saved: true })).toEqual({ saved: true });
    expect(savedInput({ saved: false })).toEqual({ saved: false });
  });
  it("rejects other keys and non-boolean states", () => {
    for (const body of [{}, { saved: "true" }, { saved: 1 }, { saved: null }, { saved: true, userId: user }, { value: 1 }]) {
      expect(() => savedInput(body)).toThrow();
    }
  });
});

describe("save reply", () => {
  it("accepts the route's { ok: true, saved } reply", () => {
    expect(savedReply({ ok: true, saved: true })).toEqual({ saved: true });
    expect(savedReply({ ok: true, saved: false })).toEqual({ saved: false });
  });
  it("rejects missing, wrong or extra fields", () => {
    for (const reply of [null, [], {}, { saved: true }, { ok: false, saved: true }, { ok: true, saved: "yes" }, { ok: true, saved: true, count: 3 }]) {
      expect(() => savedReply(reply)).toThrow();
    }
  });
});

describe("saved list query", () => {
  it("accepts no query or one signed cursor", () => {
    expect(savedListInput(query(""))).toBeUndefined();
    const cursor = savedCursor(post, time, user, key);
    expect(savedListInput(query(`after=${cursor}`))).toEqual({ cursor, postId: post, savedAt: time });
  });
  it("rejects other keys, repeated keys and malformed cursors", () => {
    const cursor = savedCursor(post, time, user, key);
    for (const value of [`tab=x`, `after=${cursor}&after=${cursor}`, `after=${cursor}&x=1`, "after=", `after=${post}`,
      `after=${post}.abc.${"a".repeat(64)}`, `after=${post}.1.${"a".repeat(63)}`, `after=not-a-uuid-at-all-not-a-uuid-at-all.1.${"a".repeat(64)}`,
      `after=${post}.${"9".repeat(16)}.${"a".repeat(64)}`]) {
      expect(() => savedListInput(query(value)), value).toThrow();
    }
  });
});

describe("saved cursor", () => {
  it("has the shape the browser checks and carries the last row's sort key", () => {
    const cursor = savedCursor(post, time, user, key);
    expect(cursor).toMatch(savedCursorPattern);
    expect(cursor.startsWith(`${post}.${time.getTime()}.`)).toBe(true);
  });
  it("verifies only for the same viewer, post and time", () => {
    const cursor = savedCursor(post, time, user, key);
    expect(() => verifySavedCursor(cursor, post, time, user, key)).not.toThrow();
    expect(() => verifySavedCursor(cursor, post, time, other, key)).toThrow();
    expect(() => verifySavedCursor(cursor, post, new Date(time.getTime() + 1), user, key)).toThrow();
    expect(() => verifySavedCursor(cursor, other, time, user, key)).toThrow();
    expect(() => verifySavedCursor(cursor, post, time, user, "b".repeat(64))).toThrow();
  });
  it("refuses an edited cursor", () => {
    const cursor = savedCursor(post, time, user, key);
    const edited = `${post}.${time.getTime() + 1}.${cursor.split(".")[2]}`;
    const parsed = savedListInput(query(`after=${edited}`))!;
    expect(() => verifySavedCursor(parsed.cursor, parsed.postId, parsed.savedAt, user, key)).toThrow();
  });
});
