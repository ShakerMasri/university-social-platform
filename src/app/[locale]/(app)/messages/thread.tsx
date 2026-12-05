"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { formatDateTime } from "@/ui/display-time";
import { Avatar } from "@/ui/components/avatar";
import { Badge } from "@/ui/components/badge";
import { Button, buttonClassName } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import { classNames } from "@/ui/class-names";
import { announceConversationRead, announceMessagesUnread, announceMessagingAccessLost } from "../../shell/shell-events";
import { historyPage, readReply, record, type History, type Message, type SendReply } from "./data";
import { MessageHTTPError, useMessageRequest } from "./use-request";
import { MessageComposer } from "./composer";
import { appendNewerMessages, prependOlderMessages } from "./history-window";
import styles from "./messages.module.css";

type ScrollPosition = { kind: "latest" } | { kind: "anchor"; id: string; offset: number; focus: boolean };

/**
 * Marks the conversation read up to the newest loaded message (plan C6). It
 * is never retried and never shows an error: if it fails or the read-mark
 * limit is reached, the dot stays and the next open tries again.
 */
async function markRead(id: string, upTo: string, scope: string) {
  try {
    const response = await fetch(`/api/conversations/${id}/read`, { method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", "X-Messaging-Scope": scope }, body: JSON.stringify({ upTo }), signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return;
    const unread = readReply(await response.json());
    announceMessagesUnread(unread); announceConversationRead(id);
  } catch { /* Silent by design: the badge catches up later. */ }
}

export function MessageThread({ locale, id, scope }: { locale: Locale; id: string; scope: string }) {
  const text = messagingText[locale], endpoint = `/api/conversations/${id}`;
  const [data, setData] = useState<History | null>(null), [feedback, setFeedback] = useState("");
  const [denied, setDenied] = useState(false), [compose, setCompose] = useState(false);
  const [recent, setRecent] = useState<{ id: string; body: string }[]>([]);
  const [olderFailed, setOlderFailed] = useState(false), [omittedNewer, setOmittedNewer] = useState(false);
  // The other person may have written more than the send's reply carried.
  const [mayHaveNewer, setMayHaveNewer] = useState(false);
  const result = useRef<HTMLDivElement>(null), viewport = useRef<HTMLDivElement>(null);
  const olderButton = useRef<HTMLButtonElement>(null);
  const position = useRef<ScrollPosition | null>(null), previousTop = useRef(0), operation = useRef(false);
  // The newest message on screen, for the next send (none while newer rows are outside the window).
  const newestShown = useRef<string | undefined>(undefined);
  function clearSnapshot() { setData(null); setRecent([]); setOlderFailed(false); setOmittedNewer(false); setMayHaveNewer(false); position.current = null; newestShown.current = undefined; }
  function deny(status?: number) {
    setDenied(true); clearSnapshot(); setCompose(false); setFeedback(text.unavailable);
    // 401: no live session; 403: another account or no profile. The inbox
    // beside this thread must clear too. A 404 concerns this conversation only.
    if (status === 401 || status === 403) announceMessagingAccessLost(status);
  }
  function failed(error: unknown, older = false) {
    const code = error instanceof MessageHTTPError ? error.status : 0;
    if ([401, 403, 404].includes(code)) deny(code);
    else if (older) setOlderFailed(true);
    setFeedback([401, 403, 404].includes(code) ? text.unavailable : code === 429 ? text.rate : older ? text.olderFailed : text.failed);
  }
  function parse(value: unknown) {
    const page = historyPage(value);
    if (page.scope !== scope) throw new MessageHTTPError(403);
    if (page.id !== id || (page.next && page.next !== page.items[0]?.id)) throw new Error("Invalid history page");
    return page;
  }
  function acceptLatest(value: unknown) {
    const page = parse(value);
    position.current = { kind: "latest" }; setData(page); setCompose(true);
    newestShown.current = page.items.at(-1)?.id;
    // Only the newest page marks read, and only while this tab is visible
    // (the request hook drops responses for a hidden tab).
    const newest = page.items.at(-1);
    if (newest) void markRead(id, newest.id, scope);
  }
  const { busy, request } = useMessageRequest(() => { clearSnapshot(); setFeedback(text.expiredView); },
    { url: `${endpoint}/messages`, apply: acceptLatest, failed });
  // Restore the visible row before paint, including when a bounded older window
  // drops newer rows from its bottom. Height-difference anchoring cannot do that.
  useLayoutEffect(() => {
    const box = viewport.current, restore = position.current;
    if (!box || !restore) return;
    if (restore.kind === "latest") {
      box.scrollTop = box.scrollHeight;
      // The history viewport can itself be below the fold. Opening a chat must
      // bring its latest row onto the screen, without moving focus.
      box.scrollIntoView({ block: "end" });
    } else {
      const anchor = box.querySelector<HTMLElement>(`[data-message-id="${restore.id}"]`);
      if (anchor) box.scrollTop += anchor.getBoundingClientRect().top - box.getBoundingClientRect().top - restore.offset;
      if (restore.focus) box.focus({ preventScroll: true });
    }
    previousTop.current = box.scrollTop; position.current = null;
  }, [data, recent]);
  async function read() {
    if (busy || operation.current || denied) return;
    operation.current = true; setFeedback(""); clearSnapshot();
    try { await request(`${endpoint}/messages`, {}, acceptLatest, failed); }
    finally { operation.current = false; result.current?.focus({ preventScroll: true }); }
  }
  async function loadOlder(focus: boolean) {
    if (busy || operation.current || denied || !data?.next || !viewport.current) return;
    const box = viewport.current, before = data.next;
    const anchor = [...box.querySelectorAll<HTMLElement>("[data-message-id]")].find(row => row.getBoundingClientRect().bottom > box.getBoundingClientRect().top);
    const restore: ScrollPosition | null = anchor ? { kind: "anchor", id: anchor.dataset.messageId!, offset: anchor.getBoundingClientRect().top - box.getBoundingClientRect().top, focus } : null;
    operation.current = true; setFeedback(""); setOlderFailed(false);
    try {
      await request(`${endpoint}/messages?before=${before}`, {}, value => {
        const page = parse(value);
        if (page.next === before) throw new Error("History cursor did not advance");
        const boundary = data.items[0];
        if (boundary && page.items.some(item => {
          const order = new Date(item.createdAt).getTime() - new Date(boundary.createdAt).getTime();
          return order > 0 || (order === 0 && item.id >= boundary.id);
        })) throw new Error("Invalid older history");
        const merged = prependOlderMessages(page.items, data.items);
        position.current = restore;
        if (merged.omittedNewer) newestShown.current = undefined;
        setData({ ...page, items: merged.items }); setOmittedNewer(current => current || merged.omittedNewer);
        setFeedback(text.olderLoaded);
      }, error => failed(error, true));
    } finally { operation.current = false; }
  }
  async function act(kind: "request" | "block", body: { decision: "accept" | "reject" } | { blocked: boolean }) {
    if (busy || operation.current || denied) return;
    operation.current = true; setFeedback("");
    try { await request(`${endpoint}/${kind}`, { method: "PUT", headers: { "Content-Type": "application/json", "X-Messaging-Scope": scope }, body: JSON.stringify(body) }, value => {
      const row = record(value);
      if (kind === "request" && (row.id !== id || !["ACCEPTED", "REJECTED"].includes(String(row.state)))) throw new Error("Invalid decision acknowledgement");
      if (kind === "block" && (!("blocked" in body) || row.blockedByMe !== body.blocked)) throw new Error("Invalid block acknowledgement");
      // An acknowledgement is not a fresh permission snapshot. Require an
      // explicit read before showing updated send/decision capabilities.
      clearSnapshot(); setFeedback(text.savedAction);
    }, failed); }
    finally { operation.current = false; result.current?.focus({ preventScroll: true }); }
  }
  function saved(reply: SendReply, body: string) {
    position.current = { kind: "latest" };
    // Sending marked the conversation read for me: the badge and the inbox dot follow.
    announceMessagesUnread(reply.unread); announceConversationRead(id);
    const mine: Message = { id: reply.messageId, body, mine: true, createdAt: reply.createdAt };
    // Without a known newest row (newer rows outside the window) or past the
    // reply's limit, the history has a gap: keep "Just sent" and ask for a refresh.
    const gap = reply.more || newestShown.current === undefined;
    // A complete reply (for example a retry that filled the gap) clears the note.
    setMayHaveNewer(gap);
    if (gap) {
      setRecent(items => [...items.filter(item => item.id !== mine.id), { id: mine.id, body }].slice(-20));
    }
    setData(current => {
      if (!current) return current;
      const pending = { pendingRemaining: current.state === "PENDING" ? Math.max(0, current.pendingRemaining - 1) : 0,
        canSend: current.canSend && (current.state !== "PENDING" || current.pendingRemaining > 1) };
      if (gap) return { ...current, ...pending };
      const merged = appendNewerMessages(current.items, [...reply.newer, mine]);
      newestShown.current = merged.items.at(-1)?.id;
      return { ...current, ...pending, items: merged.items, next: merged.droppedOlder ? merged.items[0].id : current.next };
    });
  }
  const name = data?.peer?.displayName ?? text.unknown;
  const stateText = data ? data.state === "PENDING" ? (data.initiatedByMe ? text.outgoing : text.incoming) : data.state === "ACCEPTED" ? text.accepted : text.rejectedState : "";
  return (
    <section id="conversation" tabIndex={-1} className={styles.thread} aria-labelledby={data ? "thread-heading" : undefined}>
      <p className={styles.backLink}><Link prefetch={false} href={`/${locale}/messages`}>{text.back}</Link></p>
      <div className={styles.paneHeader}>
        {data && <>
          <Avatar name={name} seed={data.peer?.directoryId ?? id} />
          <div className={styles.threadIdentity}>
            <h2 id="thread-heading" className={styles.paneTitle} dir="auto"><bdi>{name}</bdi></h2>
            <p className={styles.threadState}>
              <Badge tone={data.state === "ACCEPTED" ? "neutral" : data.state === "PENDING" ? "accent" : "danger"}>{stateText}</Badge>
              {data.contactBlocked && <Badge tone="danger">{text.blockedState}</Badge>}
            </p>
          </div>
        </>}
        <Button variant="secondary" size="compact" disabled={busy || denied} onClick={() => void read()}>{text.refresh}</Button>
      </div>
      <p className={styles.hint}>{text.refreshHint}</p>
      <div ref={result} tabIndex={-1} aria-busy={busy} className={styles.threadBody}>
        {/* Always in the DOM so announcements are heard. Without a snapshot
            the error state below announces the text instead (said once). */}
        <p role="status" className={classNames(styles.status, (!feedback || !data) && "ui-visually-hidden")}>{busy && !data ? text.loading : data ? feedback : ""}</p>
        {busy && !data && <SkeletonGroup label={text.loading}><Skeleton blockSize="3rem" /><Skeleton blockSize="3rem" /><Skeleton blockSize="3rem" /></SkeletonGroup>}
        {!data && !busy && feedback && !denied && <ErrorState title={feedback} announce action={<Button variant="secondary" onClick={() => void read()}>{text.refresh}</Button>} />}
        {denied && <ErrorState tone="denied" title={text.unavailable} announce />}
        {data && <>
          {data.state === "PENDING" && data.initiatedByMe && <p className={styles.note}>{text.remaining}: {data.pendingRemaining.toLocaleString(locale)}</p>}
          {data.contactBlocked && <p className={styles.note}>{text.blocked}</p>}
          <div className={styles.actions}>
            {data.canAccept && <Button disabled={busy} onClick={() => void act("request", { decision: "accept" })}>{text.accept}</Button>}
            {data.canReject && <Button variant="secondary" disabled={busy} onClick={() => void act("request", { decision: "reject" })}>{text.reject}</Button>}
            <Button variant={data.blockedByMe ? "secondary" : "danger"} disabled={busy} onClick={() => void act("block", { blocked: !data.blockedByMe })}>{data.blockedByMe ? text.unblock : text.block}</Button>
          </div>
          <p className={styles.hint}>{text.olderHint}</p>
          {omittedNewer && <p className={styles.note}>{text.newerOutside} <Button variant="ghost" size="compact" disabled={busy} onClick={() => void read()}>{text.latest}</Button></p>}
          <div id="message-history" className={styles.history} ref={viewport} role="region" aria-label={text.history} tabIndex={0} onScroll={() => {
            const box = viewport.current; if (!box) return;
            const upward = box.scrollTop < previousTop.current; previousTop.current = box.scrollTop;
            // Keyboard focus reveals the fallback without also activating it.
            if (upward && box.scrollTop <= 100 && !olderFailed && box.ownerDocument.activeElement !== olderButton.current) void loadOlder(false);
          }}>
            {data.next && <button type="button" ref={olderButton} className={buttonClassName("secondary", "compact")} disabled={busy} onClick={() => void loadOlder(true)}>{text.more}</button>}
            {data.items.length === 0 && <p className={styles.note}>{text.emptyHistory}</p>}
            <ol className={styles.messages}>
              {data.items.map(item => (
                <li key={item.id} data-message-id={item.id} className={classNames(styles.message, item.mine && styles.mine)}>
                  <p className={styles.messageMeta}>
                    <strong><bdi>{item.mine ? text.me : data.peer?.displayName ?? text.peer}</bdi></strong>
                    <span aria-hidden="true"> · </span>
                    <time dateTime={item.createdAt}>{formatDateTime(new Date(item.createdAt), locale)}</time>
                  </p>
                  <p className={styles.messageBody} dir="auto">{item.body}</p>
                </li>
              ))}
            </ol>
            {recent.filter(item => !data.items.some(row => row.id === item.id)).map(item => (
              <article key={item.id} data-message-id={item.id} className={classNames(styles.message, styles.mine)}>
                <p className={styles.messageMeta}><strong>{text.recent}</strong></p>
                <p className={styles.messageBody} dir="auto">{item.body}</p>
              </article>
            ))}
          </div>
          {/* Kept mounted so screen readers announce the text when it appears. */}
          <p role="status" className={styles.note}>{mayHaveNewer ? text.newMessagesMaybe : ""}</p>
          {!data.canSend && <p className={styles.note}>{text.waiting}</p>}
        </>}
      </div>
      {compose && !denied && <MessageComposer locale={locale} endpoint={`${endpoint}/messages`} conversationId={id} scope={scope}
        latest={() => newestShown.current} onSaved={saved} onUncertain={() => setMayHaveNewer(true)} onDenied={deny}
        canSend={data?.canSend ?? false} disabled={busy || !data} />}
    </section>
  );
}
