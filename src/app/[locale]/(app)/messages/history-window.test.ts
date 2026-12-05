import { describe, expect, it } from "vitest";
import { appendNewerMessages, prependOlderMessages } from "./history-window";
import type { Message } from "./data";

const message = (index: number): Message => ({ id: String(index), body: `Message ${index}`, mine: false, createdAt: new Date(index * 1000).toISOString() });
describe("older conversation history window", () => {
  it("prepends chronological older messages without duplicating an overlapping boundary or changing the input", () => {
    const older = [message(1), message(2)], current = [message(2), message(3)];
    const result = prependOlderMessages(older, current);
    expect(result.items.map(item => item.id)).toEqual(["1", "2", "3"]);
    expect(result.omittedNewer).toBe(false);
    expect(current.map(item => item.id)).toEqual(["2", "3"]);
  });
  it("keeps the older edge traversable while bounding a long reading session, then allows a fresh latest window", () => {
    let current = Array.from({ length: 20 }, (_, index) => message(index + 220));
    let omitted = false;
    for (let start = 200; start >= 0; start -= 20) {
      const result = prependOlderMessages(Array.from({ length: 20 }, (_, index) => message(start + index)), current);
      current = result.items; omitted ||= result.omittedNewer;
    }
    expect(current).toHaveLength(200); expect(omitted).toBe(true);
    expect(current[0].id).toBe("0"); expect(current.at(-1)!.id).toBe("199");
    expect(new Set(current.map(item => item.id)).size).toBe(200);
  });
});

describe("newer messages after a send", () => {
  it("appends in order without duplicates and without changing the input", () => {
    const current = [message(1), message(2)];
    const result = appendNewerMessages(current, [message(2), message(3), message(4)]);
    expect(result.items.map(item => item.id)).toEqual(["1", "2", "3", "4"]); expect(result.droppedOlder).toBe(false);
    expect(current.map(item => item.id)).toEqual(["1", "2"]);
  });
  it("puts a retried send's rows in time order, even when the other person wrote after my original send", () => {
    const mine = { ...message(5), mine: true }, later = message(7), earlier = message(4);
    const result = appendNewerMessages([message(1)], [earlier, later, mine]);
    expect(result.items.map(item => item.id)).toEqual(["1", "4", "5", "7"]);
  });
  it("keeps the newest 200 and reports that older rows left the window", () => {
    const result = appendNewerMessages(Array.from({ length: 200 }, (_, index) => message(index)), [message(200), message(201)]);
    expect(result.items).toHaveLength(200); expect(result.droppedOlder).toBe(true);
    expect(result.items[0].id).toBe("2"); expect(result.items.at(-1)!.id).toBe("201");
  });
});
