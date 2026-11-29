import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// No DOM here: effects run at once when a component is called, so the clearing
// components can be exercised as the shell and the entry frame use them.
vi.mock("react", async (importOriginal) => ({ ...await importOriginal<typeof import("react")>(), useEffect: (effect: () => void) => { effect(); } }));
import { clearOpenedCommunities, enterCommunityPage, followPathname, pendingGraceMilliseconds, resetOpenedCommunitiesForTests, setOpenedCommunitiesOwner, visibleCount } from "./community-visits-client";
import { ForgetOpenedCommunities } from "./forget-opened-communities";
import { ForgetStoredOpenedCommunities } from "./forget-stored-opened-communities";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    values,
  };
}
const reply = (body: object, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) });
let storage: ReturnType<typeof memoryStorage>;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal("window", { sessionStorage: storage });
  fetchMock = vi.fn(() => reply({ ok: true, advanced: true, savedAt: 5000 }));
  vi.stubGlobal("fetch", fetchMock);
  resetOpenedCommunitiesForTests();
  setOpenedCommunitiesOwner("USER-A");
});
afterEach(() => { vi.unstubAllGlobals(); resetOpenedCommunitiesForTests(); });
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));

describe("counts hidden after this tab opened a community", () => {
  it("hides counts read before the visit was saved, at once and then up to the confirmed time", async () => {
    enterCommunityPage("a", 1000);
    expect(sent()).toEqual([{ loadedAt: 1000 }]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/communities/a/viewed");
    expect(visibleCount("a", 3, 1000 + pendingGraceMilliseconds)).toBe(0);
    expect(visibleCount("b", 3, 1000)).toBe(3);
    await settle();
    expect(visibleCount("a", 3, 5000)).toBe(0);
    expect(visibleCount("a", 3, 5001)).toBe(3);
  });
  it("keeps hiding for the grace period when the mark is refused, and fails quietly", async () => {
    fetchMock.mockImplementationOnce(() => reply({ ok: false }, false));
    enterCommunityPage("a", 1000);
    await settle();
    expect(visibleCount("a", 3, 2000)).toBe(0);
    expect(visibleCount("a", 3, 1001 + pendingGraceMilliseconds)).toBe(3);
  });
  it("lets a cached older page re-send its time without hiding newer counts again", async () => {
    enterCommunityPage("a", 1000); await settle(); // confirmed at 5000
    followPathname("/en/communities");
    fetchMock.mockImplementationOnce(() => reply({ ok: true, advanced: false, savedAt: 9000 }));
    enterCommunityPage("a", 1000); // Back restores the same list
    await settle();
    expect(sent()).toEqual([{ loadedAt: 1000 }, { loadedAt: 1000 }]);
    expect(visibleCount("a", 2, 6000)).toBe(2); // a post made since is still new
  });
  it("records nothing for older-posts pages, the Members tab, or switching tabs within the same community", () => {
    enterCommunityPage("a"); // Members tab, or an older-posts page: no loadedAt
    enterCommunityPage("a", 1000); // back to Posts on the same community
    followPathname("/en/communities/a");
    enterCommunityPage("a", 1000);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("records a visit again after leaving the community's page", () => {
    enterCommunityPage("a", 1000);
    followPathname("/en/communities/a/posts/p");
    enterCommunityPage("a", 2000);
    followPathname("/en"); enterCommunityPage("b", 3000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("the record belongs to one account in this tab", () => {
  it("keeps it across a full load for the same account", async () => {
    enterCommunityPage("a", 1000); await settle();
    resetOpenedCommunitiesForTests(); setOpenedCommunitiesOwner("USER-A");
    expect(visibleCount("a", 3, 4000)).toBe(0);
  });
  it("is cleared by signing out", async () => {
    enterCommunityPage("a", 1000); await settle();
    clearOpenedCommunities();
    expect(storage.values.size).toBe(0);
    expect(visibleCount("a", 3, 4000)).toBe(3);
  });
  it("is never read by a different account in the same tab", async () => {
    enterCommunityPage("a", 1000); await settle();
    resetOpenedCommunitiesForTests(); setOpenedCommunitiesOwner("USER-B");
    expect(visibleCount("a", 3, 4000)).toBe(3);
    expect(storage.values.get("usp:opened-communities")).toBe(JSON.stringify({ owner: "USER-B", entries: [] }));
  });
  it("deletes another account's stored record when it is read, and never shows it", async () => {
    enterCommunityPage("a", 1000); await settle();
    const removed: string[] = [];
    const removeItem = storage.removeItem;
    storage.removeItem = (key: string) => { removed.push(key); removeItem(key); };
    resetOpenedCommunitiesForTests(); setOpenedCommunitiesOwner("USER-B");
    expect(removed).toEqual(["usp:opened-communities"]);
    expect(storage.values.get("usp:opened-communities")).not.toContain('"a"');
  });
  it("drops what this page recorded for one account when another signs in without signing out", async () => {
    // Same document: no full load, no sign-out, no session-change broadcast.
    enterCommunityPage("a", 1000); await settle();
    setOpenedCommunitiesOwner("USER-B");
    expect(visibleCount("a", 3, 4000)).toBe(3);
    expect(storage.values.get("usp:opened-communities")).toBe(JSON.stringify({ owner: "USER-B", entries: [] }));
    setOpenedCommunitiesOwner("USER-A"); // and back: nothing of A's survived the switch
    expect(visibleCount("a", 3, 4000)).toBe(3);
  });
  it("keeps what this page recorded before any account was known", async () => {
    resetOpenedCommunitiesForTests();
    enterCommunityPage("a", 1000); await settle();
    setOpenedCommunitiesOwner("USER-A");
    expect(visibleCount("a", 3, 4000)).toBe(0);
    expect(storage.values.get("usp:opened-communities")).toContain('"a"');
  });
  it("is cleared by the shell's component when a page shows no signed-in user (expired session), with nothing left in storage", async () => {
    enterCommunityPage("a", 1000); await settle();
    expect(storage.values.has("usp:opened-communities")).toBe(true);
    ForgetOpenedCommunities(); // rendered by the shell for an anonymous or unchecked session
    expect(storage.values.has("usp:opened-communities")).toBe(false);
    expect(visibleCount("a", 3, 4000)).toBe(3); // this page's copy is gone too
    setOpenedCommunitiesOwner("USER-A"); // the same account signs in again
    expect(visibleCount("a", 3, 4000)).toBe(3);
  });
  it("is deleted from storage by the sign-in and verify pages' component", async () => {
    enterCommunityPage("a", 1000); await settle();
    ForgetStoredOpenedCommunities();
    expect(storage.values.has("usp:opened-communities")).toBe(false);
  });
  it("ignores and deletes a malformed stored record", () => {
    storage.setItem("usp:opened-communities", "not json");
    resetOpenedCommunitiesForTests(); setOpenedCommunitiesOwner("USER-A");
    expect(visibleCount("a", 3, 1)).toBe(3);
    expect(storage.values.get("usp:opened-communities")).toBe(JSON.stringify({ owner: "USER-A", entries: [] }));
    storage.setItem("usp:opened-communities", JSON.stringify({ owner: "USER-A", entries: [["a", "x", null, 1], [1, 2, null, 3], "z"] }));
    resetOpenedCommunitiesForTests(); setOpenedCommunitiesOwner("USER-A");
    expect(visibleCount("a", 3, 1)).toBe(3);
  });
});
