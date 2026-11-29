import { useSyncExternalStore } from "react";
import { deleteStoredOpenedCommunities, openedCommunitiesStorageKey as storageKey } from "./opened-communities-key";

/**
 * This tab's record of communities the viewer just opened (plan C4, review
 * P2-1). Every count is read with `countedAt`, the database clock at the read;
 * every posts list carries `loadedAt` from the same clock. Opening a community
 * hides counts read before the visit was saved, in the navigation and on the
 * Communities cards alike, so a cached page (Back) or a page read before the
 * mark was saved never shows an old count again. All times are the database's,
 * so app servers' clocks never matter.
 *
 * Per community: `confirmed`, the database time after the server saved a
 * visit that moved forward; `pendingUntil`, while a mark for a newer list is in
 * flight, that list's `loadedAt` plus a grace period; and `lastLoadedAt`, the
 * newest list this tab marked, so a cached page restored by Back (an older or
 * the same `loadedAt`) never hides counts again. The server ignores such a
 * re-sent time too (it only moves forward).
 *
 * Kept in sessionStorage under the signed-in user's opaque label (derived from
 * the user id on the server; the client never sees the id), so a full load
 * keeps it. It belongs to that account only (owner, 2026-11-29): every read
 * deletes a stored record whose label is not the signed-in user's, a change of
 * account in this page drops what the page recorded for the previous one, and
 * signing out, or a page shown with no signed-in user (an expired or revoked
 * session), clears it. Entries hold only community ids and database times.
 *
 * It also remembers which community page this tab is on, so a visit is sent
 * only when a community is opened: never for older-posts pages or for
 * switching between its Posts and Members tabs (review P3-3).
 */

/** How long an unconfirmed mark hides counts read after the list was loaded. */
export const pendingGraceMilliseconds = 15_000;
/** Bounded like the membership limit; the oldest entries go first. */
const entryLimit = 500;

type Entry = { confirmed: number; pendingUntil: number | null; lastLoadedAt: number };
let entries = new Map<string, Entry>();
let owner: string | null = null;
let version = 0;
let currentCommunityPage: string | null = null;
const listeners = new Set<() => void>();

function changed() {
  version++;
  for (const listener of listeners) listener();
}

function readStored(expectedOwner: string): Map<string, Entry> {
  const stored = new Map<string, Entry>();
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "null");
    if (value === null) return stored;
    if (typeof value !== "object" || (value as { owner?: unknown }).owner !== expectedOwner) {
      deleteStoredOpenedCommunities(); // Another account's (or unreadable): never kept.
      return stored;
    }
    const rows = (value as { entries?: unknown }).entries;
    if (!Array.isArray(rows)) return stored;
    for (const row of rows.slice(-entryLimit)) {
      if (!Array.isArray(row) || typeof row[0] !== "string" || !Number.isSafeInteger(row[1]) ||
        !(row[2] === null || Number.isSafeInteger(row[2])) || !Number.isSafeInteger(row[3])) continue;
      stored.set(row[0], { confirmed: row[1], pendingUntil: row[2], lastLoadedAt: row[3] });
    }
  } catch {
    // Unreadable record or unavailable storage: start empty, and delete what can be deleted.
    deleteStoredOpenedCommunities();
  }
  return stored;
}

function persist() {
  while (entries.size > entryLimit) entries.delete(entries.keys().next().value!);
  // Nothing is stored until the signed-in user's label is known.
  if (owner) {
    try { window.sessionStorage.setItem(storageKey, JSON.stringify({ owner, entries: [...entries].map(([id, e]) => [id, e.confirmed, e.pendingUntil, e.lastLoadedAt]) })); }
    catch { /* Storage unavailable or full: the in-memory record still applies. */ }
  }
  changed();
}

function update(id: string, change: (entry: Entry | undefined) => Entry) {
  const next = change(entries.get(id));
  entries.delete(id); // Re-insert, so the newest entries are kept longest.
  entries.set(id, next);
  persist();
}

/**
 * The signed-in user's opaque label. A record stored for another label is
 * deleted. What this page recorded before any label was known is kept; what it
 * recorded under a different label is dropped, never carried over.
 */
export function setOpenedCommunitiesOwner(label: string) {
  if (owner === label) return;
  const stored = readStored(label);
  if (owner === null) for (const [id, entry] of entries) stored.set(id, entry);
  owner = label;
  entries = stored;
  persist();
}

/** Signing out (here or in another tab), or no signed-in user: forget everything this tab recorded. */
export function clearOpenedCommunities() {
  entries = new Map();
  owner = null;
  currentCommunityPage = null;
  deleteStoredOpenedCommunities();
  changed();
}

/** The count to show: zero when it was read before this tab opened the community. */
export function visibleCount(id: string, count: number, countedAt: number) {
  if (typeof window === "undefined") return count;
  const entry = entries.get(id);
  if (!entry) return count;
  return countedAt <= Math.max(entry.confirmed, entry.pendingUntil ?? 0) ? 0 : count;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Re-renders when the record changes. During hydration it shows the server's
 * counts unfiltered, so the first render matches the server's HTML.
 */
export function useOpenedCommunities(): typeof visibleCount {
  const current = useSyncExternalStore(subscribe, () => version, () => -1);
  return current < 0 ? serverCount : visibleCount;
}
const serverCount: typeof visibleCount = (_id, count) => count;

/**
 * A community page (Posts or Members, any page of posts) is on screen. With
 * `loadedAt` (the first page of Posts, for a member), and when the tab was
 * not already on this community's page, the visit is sent as of that list. A
 * newer list hides counts at once; a cached older one (Back) changes nothing
 * here. A refused or rate-limited mark fails quietly (owner A3): the hidden
 * count returns once the grace period has passed for later reads.
 */
export function enterCommunityPage(id: string, loadedAt?: number) {
  const reopened = currentCommunityPage !== id;
  currentCommunityPage = id;
  if (loadedAt === undefined || !reopened) return;
  const newer = loadedAt > (entries.get(id)?.lastLoadedAt ?? 0);
  if (newer) update(id, entry => ({ confirmed: entry?.confirmed ?? 0, pendingUntil: loadedAt + pendingGraceMilliseconds, lastLoadedAt: loadedAt }));
  fetch(`/api/communities/${id}/viewed`, {
    method: "POST", cache: "no-store", keepalive: true,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loadedAt }),
  })
    .then(async response => {
      if (!response.ok) return;
      const body: unknown = await response.json();
      const reply = body && typeof body === "object" ? body as Record<string, unknown> : {};
      if (typeof reply.advanced !== "boolean" || !Number.isSafeInteger(reply.savedAt)) return;
      const savedAt = reply.savedAt as number, entry = entries.get(id);
      if (!entry) return; // Cleared meanwhile (signed out).
      update(id, () => ({
        confirmed: reply.advanced ? Math.max(entry.confirmed, savedAt) : entry.confirmed,
        pendingUntil: entry.lastLoadedAt === loadedAt ? null : entry.pendingUntil,
        lastLoadedAt: entry.lastLoadedAt,
      }));
    })
    .catch(() => undefined);
}

/** The tab moved to `pathname`: leaving a community's page ends that visit. */
export function followPathname(pathname: string) {
  if (currentCommunityPage && !pathname.endsWith(`/communities/${currentCommunityPage}`)) currentCommunityPage = null;
}

/** For unit tests only: forget everything without touching storage. */
export function resetOpenedCommunitiesForTests() {
  entries = new Map(); owner = null; currentCommunityPage = null; version = 0; listeners.clear();
}
