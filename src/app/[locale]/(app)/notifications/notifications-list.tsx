"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { notificationText } from "@/i18n/notifications";
import { shellText } from "@/i18n/shell";
import { useHydrated } from "@/app/use-hydrated";
import { Badge } from "@/ui/components/badge";
import { Button, buttonClassName } from "@/ui/components/button";
import { EmptyState } from "@/ui/components/state";
import { formatDateTime } from "@/ui/display-time";
import { CursorList } from "../communities/cursor-list";
import { notificationKindLabel, notificationOpenResponse, notificationPageResponse, type NotificationItem } from "./content-data";
import { announceNotificationRead, announceNotificationsCleared, noteNotificationChange, onUnreadCount } from "../../shell/shell-events";
import { refreshUnreadCount } from "../../shell/notification-requests";
import styles from "./notifications.module.css";

type Initial = { items: NotificationItem[]; next: string | null; unread: number; scope: string };

/**
 * The viewer's notifications, newest first. Every row is one button that
 * opens the notification through the owner-checked open endpoint. The list
 * shows only what the server returned for the viewer's current memberships;
 * a changed access scope refreshes the page instead of mixing old and new.
 */
export function NotificationsList({ locale, initial }: { locale: Locale; initial: Initial }) {
  const text = notificationText[locale], hydrated = useHydrated(), router = useRouter(), feedback = useRef<HTMLParagraphElement>(null), submitting = useRef(false);
  const pathname = usePathname(), pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [unavailable, setUnavailable] = useState(false);
  const [unread, setUnread] = useState(initial.unread);
  // Read state only moves forward, so once the server's count was 0 every row
  // listed here is read, even if a later notification raises the count. This
  // corrects the rows after a lost open or "Mark all" response. A count above
  // 0 cannot say which row was read; those rows update on the next load.
  const [allRead, setAllRead] = useState(initial.unread === 0);
  const applyUnread = useCallback((count: number) => { setUnread(count); if (count === 0) setAllRead(true); }, []);
  const [source, setSource] = useState({ initial, locale, pathname });
  // A server refresh replaces the snapshot. Reset during render so an old
  // count or state is never painted under new props.
  if (source.initial !== initial || source.locale !== locale || source.pathname !== pathname) {
    setSource({ initial, locale, pathname }); setUnread(initial.unread); setAllRead(initial.unread === 0); setUnavailable(false); setBusy(false);
    if (source.locale !== locale || source.pathname !== pathname) setMessage("");
  }
  useEffect(() => () => {
    pending.current?.abort(); pending.current = null; submitting.current = false;
  }, [initial, locale, pathname]);
  // A count read that started before this snapshot (for example after a
  // failed open on another page) may predate a notification listed here: it
  // must not set "all read" (review P3-1). Taking a snapshot counts as a
  // change, so such an answer is dropped. A layout effect runs in the same
  // step as the commit that shows the snapshot, so no answer can land in
  // between (re-review); it also runs before the subscription below.
  useLayoutEffect(() => { noteNotificationChange(); }, [initial, locale, pathname]);
  // Any surface that corrects the server's unread count (this page, the
  // header preview, Home's panel) announces it; the summary line follows.
  useEffect(() => onUnreadCount(applyUnread), [applyUnread]);
  const parsePage = useCallback((value: unknown) => {
    const page = notificationPageResponse(value);
    if (page.scope !== initial.scope) { setUnavailable(true); router.refresh(); throw new Error("Access changed"); }
    applyUnread(page.unread); return page;
  }, [initial.scope, router, applyUnread]);

  async function act(id?: string) {
    if (submitting.current) return;
    const controller = new AbortController(); pending.current = controller;
    const current = () => pending.current === controller;
    noteNotificationChange();
    let opening = false, denied = false;
    submitting.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch(id ? `/api/notifications/${id}/open` : "/api/notifications/read-all", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) });
      if (!current()) return;
      if ([401, 403, 404].includes(response.status)) { denied = true; setUnavailable(true); router.refresh(); throw new Error("Notifications unavailable"); }
      if (response.status === 429) { setMessage(text.rate); return; }
      if (!response.ok) throw new Error("Notification action failed");
      if (id) {
        const target = notificationOpenResponse(await response.json(), id);
        if (!current()) return;
        // The header keeps its layout across this client navigation. Only the
        // server knows whether this request marked it read: this list may be
        // outdated (for example after Back).
        if (target.markedRead) announceNotificationRead();
        router.push(`/${locale}/communities/${target.communityId}/posts/${target.postId}?notification=${id}`);
        opening = true;
      } else { announceNotificationsCleared(); setMessage(text.marked); router.refresh(); }
    } catch {
      if (!current()) return;
      setMessage(id && !denied ? text.openFailed : text.failed);
      // The request may have reached the server before failing here (a lost
      // response), so the counts could be out of date: read the server's count
      // for the header and this page (owner, Stage 6). Not a page refresh: a
      // refresh landing during the user's retry would cancel that retry. An
      // answer that arrives after a newer change on any surface is ignored;
      // an accepted one reaches this page's summary through onUnreadCount.
      if (!denied) void refreshUnreadCount();
    } finally {
      if (current()) {
        submitting.current = false; setBusy(false);
        // Navigation owns destination focus. Feedback from a completed action
        // must also stay obsolete after a later action/refresh/unmount.
        if (!opening) requestAnimationFrame(() => { if (current()) feedback.current?.focus(); });
      }
    }
  }

  return (
    <div className={styles.list} aria-busy={busy}>
      {!unavailable && (
        <>
          <div className={styles.toolbar}>
            <p className={styles.summary} data-notifications-unread={unread}>
              {unread > 0 ? text.unreadCount.replace("{count}", unread.toLocaleString(locale)) : text.allRead}
            </p>
            <Button variant="secondary" size="compact" disabled={!hydrated || busy || unread === 0} onClick={() => void act()}>{text.markAll}</Button>
          </div>
          <CursorList initial={initial} endpoint="/api/notifications" parsePage={parsePage} locale={locale} moreLabel={text.more} itemPrefix="notification" buttonClassName={buttonClassName("secondary")}>
            {items => items.length === 0
              ? <EmptyState headingLevel={2} title={text.empty} description={text.emptyHint} />
              : (
                <ul className={styles.rows}>
                  {items.map(item => (
                    <li key={item.id}>
                      <NotificationRow locale={locale} item={allRead ? { ...item, read: true } : item} disabled={!hydrated || busy} onOpen={() => void act(item.id)} />
                    </li>
                  ))}
                </ul>
              )}
          </CursorList>
        </>
      )}
      {/* Stays in the layout while empty, so focusing it never fails. */}
      <p ref={feedback} className={styles.feedback} role="status" tabIndex={-1}>{message}</p>
    </div>
  );
}

/** One notification: kind, the post's title, time and unread state, as one button. */
function NotificationRow({ locale, item, disabled, onOpen }: { locale: Locale; item: NotificationItem; disabled: boolean; onOpen: () => void }) {
  return (
    <button type="button" id={`notification-${item.id}`} className={styles.row} data-unread={!item.read} disabled={disabled} onClick={onOpen}>
      <span className={styles.kind}>
        {!item.read && <span className={styles.dot} aria-hidden="true" />}
        <Badge tone={item.kind === "ANNOUNCEMENT" ? "announcement" : "neutral"}>{notificationKindLabel(item.kind, locale)}</Badge>
        {!item.read && <span className="ui-visually-hidden"> · {shellText[locale].unreadMarker}</span>}
      </span>
      <bdi className={styles.title} dir="auto">{item.title}</bdi>
      <time className={styles.time} dateTime={item.createdAt.toISOString()}>{formatDateTime(item.createdAt, locale)}</time>
    </button>
  );
}
