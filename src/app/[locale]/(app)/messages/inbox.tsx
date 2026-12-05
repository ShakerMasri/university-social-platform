"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { formatDateTime } from "@/ui/display-time";
import { Avatar } from "@/ui/components/avatar";
import { Button } from "@/ui/components/button";
import { ButtonLink } from "@/ui/components/button";
import { EmptyState, ErrorState } from "@/ui/components/state";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import { classNames } from "@/ui/class-names";
import { announceMessagesUnread, onConversationRead, onMessagingAccessLost } from "../../shell/shell-events";
import { conversationPage, type ConversationPage, type InboxRow } from "./data";
import { MessageHTTPError, useMessageRequest } from "./use-request";
import styles from "./messages.module.css";

function stateLabel(row: InboxRow, text: (typeof messagingText)[Locale]) {
  if (row.contactBlocked) return text.blockedState;
  if (row.state === "PENDING") return row.initiatedByMe ? text.outgoing : text.incoming;
  return row.state === "ACCEPTED" ? text.accepted : text.rejectedState;
}

/**
 * The conversation list, newest activity first (plan C6). Each unread
 * conversation has a dot, a bold name and "unread" in its link name. No
 * message text is shown (owner decision). The page's unread count updates the
 * Messages badge; a read mark in the open thread clears that row's dot.
 */
export function MessageInbox({ locale, scope }: { locale: Locale; scope: string }) {
  // The URL may carry the id in any letter case; ids are lower case.
  const text = messagingText[locale], current = useSelectedLayoutSegment()?.toLowerCase() ?? null;
  const [data, setData] = useState<ConversationPage | null>(null), [feedback, setFeedback] = useState("");
  const [denied, setDenied] = useState(false), last = useRef<string | undefined>(undefined), result = useRef<HTMLDivElement>(null);
  function accept(value: unknown, after?: string) {
    const page = conversationPage(value);
    if (page.scope !== scope) { setDenied(true); throw new MessageHTTPError(403); }
    if (page.next && page.next === after) throw new Error("Cursor did not advance");
    setData(page); announceMessagesUnread(page.unread);
  }
  function failed(error: unknown) {
    const code = error instanceof MessageHTTPError ? error.status : 0;
    if ([401, 403, 404].includes(code)) setDenied(true);
    setFeedback([401, 403, 404].includes(code) ? text.unavailable : code === 429 ? text.rate : text.failed);
  }
  const { busy, request } = useMessageRequest(() => { setData(null); setFeedback(text.expiredView); }, { url: "/api/conversations", apply: accept, failed });
  useEffect(() => onConversationRead(id => setData(page => page && {
    ...page, items: page.items.map(row => row.id === id ? { ...row, unread: false } : row),
  })), []);
  // The open conversation was refused. 401: the session is gone, so this list
  // is no longer this viewer's to see. 403: maybe another account, maybe only
  // a refusal (a block): clear the list and read it again; a read under a
  // different account fails its scope check and leaves it cleared.
  const recheck = useRef(() => {});
  useEffect(() => { recheck.current = () => { void read(undefined, false); }; });
  useEffect(() => onMessagingAccessLost(status => {
    if (status === 401) { setData(null); setDenied(true); setFeedback(text.unavailable); }
    else recheck.current();
  }), [text.unavailable]);
  async function read(after?: string, focus = true) {
    last.current = after; setData(null); setFeedback("");
    await request(`/api/conversations${after ? `?after=${after}` : ""}`, {}, value => accept(value, after), failed);
    if (focus) result.current?.focus();
  }
  return (
    <section id="conversations" tabIndex={-1} className={styles.inbox} aria-labelledby="inbox-heading">
      <div className={styles.paneHeader}>
        <h2 id="inbox-heading" className={styles.paneTitle}>{text.inbox}</h2>
        <Button variant="secondary" size="compact" disabled={busy || denied} onClick={() => void read()}>{text.refreshInbox}</Button>
      </div>
      <p className={styles.hint}>{text.refreshHint}</p>
      <div ref={result} tabIndex={-1} aria-busy={busy} className={styles.inboxBody}>
        <p role="status" className="ui-visually-hidden">{busy ? text.loadingInbox : ""}</p>
        {busy && <SkeletonGroup label={text.loadingInbox}><Skeleton blockSize="4rem" /><Skeleton blockSize="4rem" /><Skeleton blockSize="4rem" /></SkeletonGroup>}
        {!busy && feedback && (denied
          ? <ErrorState tone="denied" title={feedback} announce />
          : <ErrorState title={feedback} announce action={<Button variant="secondary" onClick={() => void read(last.current)}>{text.refreshInbox}</Button>} />)}
        {data && data.items.length === 0 && (
          <EmptyState title={text.empty} action={<ButtonLink href={`/${locale}/search?tab=people`} prefetch={false}>{text.findPeople}</ButtonLink>} />
        )}
        {data && data.items.length > 0 && (
          <ul className={styles.rows}>
            {data.items.map(row => {
              const name = row.peer?.displayName ?? text.unknown;
              return (
                <li key={row.id}>
                  <Link prefetch={false} href={`/${locale}/messages/${row.id}`} aria-current={current === row.id ? "page" : undefined}
                    className={classNames(styles.row, row.unread && styles.unreadRow)}>
                    <Avatar name={name} seed={row.peer?.directoryId ?? row.id} />
                    <span className={styles.rowText}>
                      <span className={styles.rowName}><bdi>{name}</bdi>{row.unread && <span className="ui-visually-hidden">{text.separator}{text.unreadMarker}</span>}</span>
                      <span className={styles.rowMeta}>
                        <span>{stateLabel(row, text)}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={row.activeAt}><span className="ui-visually-hidden">{text.lastMessage} </span>{formatDateTime(new Date(row.activeAt), locale)}</time>
                      </span>
                    </span>
                    {row.unread && <span className={styles.unreadDot} aria-hidden="true" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {data?.next && <Button variant="secondary" disabled={busy} onClick={() => void read(data.next!)}>{text.next}</Button>}
      </div>
    </section>
  );
}
