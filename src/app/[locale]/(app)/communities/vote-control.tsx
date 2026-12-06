"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { voteText } from "@/i18n/votes";
import { voteSummary, type VoteSummary, type VoteValue } from "@/server/votes/policy";
import { Button } from "@/ui/components/button";
import { VoteControl as VotePill, type VoteDirection } from "@/ui/components/vote-control";
import { markFocusRecovery } from "../focus-recovery";
import styles from "./vote-control.module.css";

const direction: Record<VoteValue, VoteDirection | null> = { [-1]: "down", 0: null, 1: "up" };

/**
 * Saves votes for one post, comment or reply. Shows the upvote count only
 * (owner decision 2026-11-29); the server never sends downvote totals. A
 * refused vote (401/403/404) keeps the control in place but unavailable (so
 * keyboard focus on it is not dropped, as Save does) and refreshes the page
 * so it can show the "no access" state; an unconfirmed vote keeps the choice for a
 * safe retry, since the request is a desired state and repeating it is safe.
 */
export function VoteControl({ initial, endpoint, locale }: { initial: VoteSummary; endpoint: string; locale: Locale }) {
  const router = useRouter(), text = voteText[locale];
  const [source, setSource] = useState(initial), [vote, setVote] = useState(initial);
  const [busy, setBusy] = useState(false), [desired, setDesired] = useState<VoteValue | null>(null), [message, setMessage] = useState("");
  const [unavailable, setUnavailable] = useState(false), pending = useRef<AbortController | null>(null);
  // Retry is offered after an unconfirmed vote and stays mounted (busy) while
  // it runs, so pressing it never drops keyboard focus.
  const [retryable, setRetryable] = useState(false), area = useRef<HTMLDivElement>(null);
  /** Before Retry goes away: if it has focus, move focus to Upvote, which stays in place. */
  function keepFocusOnRetryRemoval() {
    const retry = area.current?.querySelector<HTMLElement>("[data-vote-retry]");
    if (retry && retry === document.activeElement) area.current?.querySelector<HTMLElement>('[role="group"] button')?.focus();
  }
  // A refresh after a refusal usually brings `canVote: false`: stay unavailable
  // (focusable) instead of becoming disabled, which would drop focus.
  if (source !== initial) { setSource(initial); setVote(initial); setBusy(false); setDesired(null); setRetryable(false); setMessage(current => unavailable && !initial.canVote ? current : ""); setUnavailable(current => current && !initial.canVote); }
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, [initial, endpoint]);

  async function submit(value: VoteValue) {
    if (pending.current || !vote.canVote || unavailable) return;
    const controller = new AbortController();
    pending.current = controller; setDesired(value); setBusy(true); setMessage("");
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value }), cache: "no-store", signal: controller.signal });
      if (pending.current !== controller) return;
      if ([401, 403, 404].includes(response.status)) {
        // Retry would only mislead now: it goes, and focus moves to the unavailable Upvote.
        // If the refresh turns the page into "no access", that state's heading takes focus.
        keepFocusOnRetryRemoval(); setRetryable(false);
        setUnavailable(true); setMessage(text.unavailable); markFocusRecovery(); router.refresh(); return;
      }
      if (!response.ok) { setRetryable(true); setMessage(response.status === 429 ? text.rate : text.failed); return; }
      const result = voteSummary(await response.json());
      if (pending.current !== controller) return;
      if (result.value !== value) throw new Error("Unconfirmed vote state");
      keepFocusOnRetryRemoval(); setRetryable(false);
      setVote(result); setDesired(null); setMessage(value === 1 ? text.saved : value === -1 ? text.downSaved : text.removed);
    } catch { if (pending.current === controller) { setRetryable(true); setMessage(text.failed); } }
    finally { clearTimeout(timeout); if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }

  // The pressed state shows the confirmed vote; an unconfirmed choice waits
  // behind Retry, so a failure never shows a vote that was not saved.
  function press(pressed: VoteDirection) {
    const value: VoteValue = pressed === "up" ? 1 : -1;
    void submit(vote.value === value ? 0 : value);
  }

  return <div ref={area} className={styles.vote} data-vote="">
    <VotePill
      upvotes={vote.upvotes} current={direction[vote.value]} locale={locale} labels={text}
      onVote={press} disabled={!vote.canVote && !unavailable} pending={busy} unavailable={unavailable} hint={vote.canVote ? undefined : text.hint}
    />
    {retryable && desired !== null && <Button variant="ghost" size="compact" pending={busy} data-vote-retry="" onClick={() => void submit(desired)}>{text.retry}</Button>}
    <p className={styles.message} aria-live="polite" data-vote-message="">{message}</p>
  </div>;
}
