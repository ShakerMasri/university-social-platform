// Same-page signals from a page to the app shell header. The shared (app)
// layout is not re-rendered on client navigation, so a page that changes what
// the header shows tells it directly instead of refreshing the whole route.
// Only this tab hears them; a full load or router.refresh() brings the
// server's values again.
const notificationReadEvent = "usp:notification-read";
const displayNameEvent = "usp:display-name";

// One counter for every change to the viewer's notification state in this
// tab, from any surface (notifications page, header preview, Home's panel):
// an action starting, an item marked read, all cleared, or a fresh count. A
// count read earlier is stale once the counter has moved (review P3-2).
let notificationChanges = 0;

/** Marks a notification action as started, so older count reads are ignored. */
export function noteNotificationChange() {
  notificationChanges += 1;
}

/** The current change counter; compare it before and after a count read. */
export function notificationChangeCount() {
  return notificationChanges;
}

/** Opening a notification just marked it read (the server said so). */
export function announceNotificationRead() {
  noteNotificationChange();
  window.dispatchEvent(new Event(notificationReadEvent));
}

export function onNotificationRead(listener: () => void) {
  window.addEventListener(notificationReadEvent, listener);
  return () => window.removeEventListener(notificationReadEvent, listener);
}

const notificationsClearedEvent = "usp:notifications-cleared";

/** Every notification the user can see was just marked read. */
export function announceNotificationsCleared() {
  noteNotificationChange();
  window.dispatchEvent(new Event(notificationsClearedEvent));
}

export function onNotificationsCleared(listener: () => void) {
  window.addEventListener(notificationsClearedEvent, listener);
  return () => window.removeEventListener(notificationsClearedEvent, listener);
}

const unreadCountEvent = "usp:unread-count";

/** A page just read the server's unread count (for example Home's side panel). */
export function announceUnreadCount(count: number) {
  noteNotificationChange();
  window.dispatchEvent(new CustomEvent<number>(unreadCountEvent, { detail: count }));
}

export function onUnreadCount(listener: (count: number) => void) {
  const handler = (event: Event) => {
    const count = (event as CustomEvent<unknown>).detail;
    if (Number.isSafeInteger(count) && (count as number) >= 0) listener(count as number);
  };
  window.addEventListener(unreadCountEvent, handler);
  return () => window.removeEventListener(unreadCountEvent, handler);
}

/** The signed-in user saved a new display name. */
export function announceDisplayName(name: string) {
  window.dispatchEvent(new CustomEvent<string>(displayNameEvent, { detail: name }));
}

export function onDisplayName(listener: (name: string) => void) {
  const handler = (event: Event) => {
    const name = (event as CustomEvent<unknown>).detail;
    if (typeof name === "string") listener(name);
  };
  window.addEventListener(displayNameEvent, handler);
  return () => window.removeEventListener(displayNameEvent, handler);
}

const communityCountsEvent = "usp:community-counts";

type CommunityCounts = { counts: Readonly<Record<string, number>>; countedAt: number };

/**
 * A page just read the server's "N new" counts (the Communities page), at
 * server time `countedAt`. The navigation keeps whichever read is newer.
 */
export function announceCommunityCounts(counts: Readonly<Record<string, number>>, countedAt: number) {
  window.dispatchEvent(new CustomEvent<CommunityCounts>(communityCountsEvent, { detail: { counts, countedAt } }));
}

export function onCommunityCounts(listener: (counts: ReadonlyMap<string, number>, countedAt: number) => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail as Partial<CommunityCounts> | null;
    if (!detail || typeof detail !== "object" || !Number.isSafeInteger(detail.countedAt)) return;
    const raw = detail.counts;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
    const counts = new Map<string, number>();
    for (const [id, count] of Object.entries(raw)) if (Number.isSafeInteger(count) && (count as number) >= 0) counts.set(id, count as number);
    listener(counts, detail.countedAt!);
  };
  window.addEventListener(communityCountsEvent, handler);
  return () => window.removeEventListener(communityCountsEvent, handler);
}

const communitiesChangedEvent = "usp:communities-changed";

/** The viewer's own community list changed without a refresh (a community was created). */
export function announceCommunitiesChanged() {
  window.dispatchEvent(new Event(communitiesChangedEvent));
}

export function onCommunitiesChanged(listener: () => void) {
  window.addEventListener(communitiesChangedEvent, listener);
  return () => window.removeEventListener(communitiesChangedEvent, listener);
}

const messagesUnreadEvent = "usp:messages-unread";

/**
 * A messaging response just carried the server's unread conversation count
 * (the inbox page or a read mark). The Messages badge shows it; there is no
 * polling, so it does not change on its own while browsing (plan C6).
 */
export function announceMessagesUnread(count: number) {
  window.dispatchEvent(new CustomEvent<number>(messagesUnreadEvent, { detail: count }));
}

export function onMessagesUnread(listener: (count: number) => void) {
  const handler = (event: Event) => {
    const count = (event as CustomEvent<unknown>).detail;
    if (Number.isSafeInteger(count) && (count as number) >= 0) listener(count as number);
  };
  window.addEventListener(messagesUnreadEvent, handler);
  return () => window.removeEventListener(messagesUnreadEvent, handler);
}

const conversationReadEvent = "usp:conversation-read";

/** The server just accepted my read mark for this conversation: its inbox dot goes. */
export function announceConversationRead(conversationId: string) {
  window.dispatchEvent(new CustomEvent<string>(conversationReadEvent, { detail: conversationId }));
}

export function onConversationRead(listener: (conversationId: string) => void) {
  const handler = (event: Event) => {
    const id = (event as CustomEvent<unknown>).detail;
    if (typeof id === "string") listener(id);
  };
  window.addEventListener(conversationReadEvent, handler);
  return () => window.removeEventListener(conversationReadEvent, handler);
}

const messagingAccessLostEvent = "usp:messaging-access-lost";

/**
 * A messaging request was refused with 401 (no live session) or 403 (another
 * signed-in account, no profile, or a refusal such as a block). Other private
 * panes must not keep showing what may no longer be this viewer's: on 401 they
 * clear; on 403 they clear and check again. A 404 (one conversation) is not this.
 */
export function announceMessagingAccessLost(status: 401 | 403) {
  window.dispatchEvent(new CustomEvent<number>(messagingAccessLostEvent, { detail: status }));
}

export function onMessagingAccessLost(listener: (status: 401 | 403) => void) {
  const handler = (event: Event) => {
    const status = (event as CustomEvent<unknown>).detail;
    if (status === 401 || status === 403) listener(status);
  };
  window.addEventListener(messagingAccessLostEvent, handler);
  return () => window.removeEventListener(messagingAccessLostEvent, handler);
}
