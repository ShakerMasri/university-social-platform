import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { announceCommunitiesChanged, announceCommunityCounts, announceDisplayName, announceNotificationRead, announceNotificationsCleared, announceUnreadCount, onCommunitiesChanged, onCommunityCounts, onDisplayName, onNotificationRead, onNotificationsCleared, onUnreadCount } from "./shell-events";

beforeEach(() => { vi.stubGlobal("window", new EventTarget()); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("page-to-header signals", () => {
  it("tells the header that a notification was read, until it stops listening", () => {
    const listener = vi.fn(), stop = onNotificationRead(listener);
    announceNotificationRead(); expect(listener).toHaveBeenCalledTimes(1);
    stop(); announceNotificationRead(); expect(listener).toHaveBeenCalledTimes(1);
  });
  it("tells the header that every notification was marked read, separately from single reads", () => {
    const cleared = vi.fn(), read = vi.fn(), stopCleared = onNotificationsCleared(cleared), stopRead = onNotificationRead(read);
    announceNotificationsCleared(); expect(cleared).toHaveBeenCalledTimes(1); expect(read).not.toHaveBeenCalled();
    stopCleared(); stopRead(); announceNotificationsCleared(); expect(cleared).toHaveBeenCalledTimes(1);
  });
  it("passes on a valid unread count and ignores malformed ones", () => {
    const listener = vi.fn(), stop = onUnreadCount(listener);
    announceUnreadCount(3); announceUnreadCount(0);
    for (const detail of [-1, 1.5, "2", null]) window.dispatchEvent(new CustomEvent("usp:unread-count", { detail }));
    expect(listener.mock.calls).toEqual([[3], [0]]);
    stop(); announceUnreadCount(4); expect(listener).toHaveBeenCalledTimes(2);
  });
  it("passes a saved display name and ignores malformed events", () => {
    const listener = vi.fn(), stop = onDisplayName(listener);
    announceDisplayName("Synthetic أحمد");
    window.dispatchEvent(new CustomEvent("usp:display-name", { detail: { name: "not a string" } }));
    expect(listener).toHaveBeenCalledExactlyOnceWith("Synthetic أحمد");
    stop(); announceDisplayName("Later"); expect(listener).toHaveBeenCalledTimes(1);
  });
  it("passes on valid community counts with their read time and drops malformed ones", () => {
    const listener = vi.fn(), stop = onCommunityCounts(listener);
    announceCommunityCounts({ a: 3, b: 0 }, 1000);
    window.dispatchEvent(new CustomEvent("usp:community-counts", { detail: { counts: { a: -1, b: 1.5, c: "2", d: 4 }, countedAt: 2000 } }));
    for (const detail of [{ counts: { a: 1 } }, { counts: { a: 1 }, countedAt: 1.5 }, { counts: [1], countedAt: 3 }, null, [1]]) {
      window.dispatchEvent(new CustomEvent("usp:community-counts", { detail }));
    }
    expect(listener.mock.calls.map(([counts, countedAt]) => [[...counts], countedAt])).toEqual([[[["a", 3], ["b", 0]], 1000], [[["d", 4]], 2000]]);
    stop(); announceCommunityCounts({ a: 1 }, 4000); expect(listener).toHaveBeenCalledTimes(2);
  });
  it("tells the navigation that the user's community list changed", () => {
    const listener = vi.fn(), stop = onCommunitiesChanged(listener);
    announceCommunitiesChanged(); expect(listener).toHaveBeenCalledTimes(1);
    stop(); announceCommunitiesChanged(); expect(listener).toHaveBeenCalledTimes(1);
  });
});
