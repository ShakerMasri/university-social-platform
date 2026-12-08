import { notificationOpenResponse, notificationPageResponse } from "@/app/[locale]/(app)/notifications/content-data";
import { announceUnreadCount, notificationChangeCount } from "./shell-events";

// Browser requests shared by the header preview and Home's side panel. Both
// use the owner-checked notification endpoints; nothing here is cached.
const requestTimeoutMs = 15_000;
/** How many notifications the header preview and Home's panel show; the rest are on /notifications. */
export const notificationPreviewSize = 5;

/** A failed request, with the HTTP status when there was a response. */
export class NotificationRequestError extends Error {
  readonly status: number | null;
  constructor(status: number | null) { super("Notification request failed"); this.status = status; }
}

/** The newest page of the viewer's notifications. */
export async function fetchNotificationPage(signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch("/api/notifications", { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)]) });
  } catch { throw new NotificationRequestError(null); }
  if (!response.ok) throw new NotificationRequestError(response.status);
  return notificationPageResponse(await response.json());
}

/** Opens one notification: where to go, and whether this request marked it read. */
export async function openNotification(id: string) {
  const response = await fetch(`/api/notifications/${id}/open`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store", signal: AbortSignal.timeout(requestTimeoutMs) });
  if (!response.ok) throw new NotificationRequestError(response.status);
  return notificationOpenResponse(await response.json(), id);
}

/**
 * After a failed open or mark-all, reads the server's unread count and passes
 * it to the header. The request may have been applied before its response was
 * lost, and a same-value refresh would not correct the header (Stage 8 item
 * P3-c, moved to Stage 6 by the owner). If any notification change happened
 * in this tab meanwhile, from any surface (for example a successful "Mark all
 * as read" or another open), this older count is dropped. Returns the count it
 * passed on, or null. Failure here changes nothing.
 */
export async function refreshUnreadCount() {
  const started = notificationChangeCount();
  try {
    const page = await fetchNotificationPage(new AbortController().signal);
    if (notificationChangeCount() !== started) return null;
    announceUnreadCount(page.unread);
    return page.unread;
  } catch {
    // The header keeps its last count; the next full load corrects it.
    return null;
  }
}
