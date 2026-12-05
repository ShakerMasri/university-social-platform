"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { messageInput } from "@/server/messaging/policy";
import { useHydrated } from "@/app/use-hydrated";
import { Button } from "@/ui/components/button";
import { TextField } from "@/ui/components/field";
import { conversationPage, sendReply, type SendReply } from "./data";
import { MessageHTTPError, useMessageRequest } from "./use-request";
import styles from "./messages.module.css";

type Draft = { body: string; requestId: string; after?: string };

/**
 * Sends one message. A send whose answer was lost keeps its exact text and
 * request id for an explicit retry (the server reconciles duplicates). In a
 * thread, `latest` gives the newest message on screen, so the reply carries the
 * other person's newer messages (plan C6).
 */
export function MessageComposer({ locale, endpoint, conversationId, scope, latest, onSaved, onUncertain, onDenied, canSend = true, disabled = false }: {
  locale: Locale; endpoint: string; conversationId?: string;
  latest?: () => string | undefined;
  onSaved?: (reply: SendReply, body: string) => void; onUncertain?: () => void; onDenied?: (status: number) => void;
  canSend?: boolean; disabled?: boolean;
  scope: string;
}) {
  const text = messagingText[locale], hydrated = useHydrated(), router = useRouter();
  const [body, setBody] = useState(""), [feedback, setFeedback] = useState("");
  const [retry, setRetry] = useState<Draft | null>(null);
  const [denied, setDenied] = useState(false), status = useRef<HTMLParagraphElement>(null);
  const submitting = useRef(false);
  const [paused, setPaused] = useState(false);
  const { busy, request } = useMessageRequest(() => { if (!conversationId) setPaused(true); setFeedback(retry ? text.uncertain : text.expiredView); });
  async function resume() {
    await request("/api/conversations", {}, value => {
      if (conversationPage(value).scope !== scope) throw new MessageHTTPError(403);
      setPaused(false); setFeedback(retry ? text.uncertain : "");
    }, error => {
      const code = error instanceof MessageHTTPError ? error.status : 0;
      if ([401, 403, 404].includes(code)) { setBody(""); setRetry(null); setDenied(true); setFeedback(text.unavailable); }
      else setFeedback(code === 429 ? text.rate : text.failed);
    });
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || disabled || paused || denied || (!canSend && !retry)) return;
    submitting.current = true;
    let input: Draft;
    try {
      const after = latest?.();
      input = retry ?? messageInput({ body, requestId: crypto.randomUUID(), ...(after ? { after } : {}) });
    } catch { submitting.current = false; setFeedback(text.invalid); status.current?.focus(); return; }
    // Save the exact key/text before the network call; never replace an
    // ambiguous submission with a new key or silently resend it on state changes.
    setRetry(input); setFeedback("");
    await request(endpoint, { method: "POST", headers: { "Content-Type": "application/json", "X-Messaging-Scope": scope }, body: JSON.stringify(input) }, value => {
      const reply = sendReply(value);
      if (conversationId && reply.conversationId !== conversationId) throw new Error("Invalid conversation acknowledgement");
      setRetry(null); setBody(""); setFeedback(text.saved);
      if (onSaved) onSaved(reply, input.body);
      else router.push(`/${locale}/messages/${reply.conversationId}`);
    }, error => {
      const code = error instanceof MessageHTTPError ? error.status : 0;
      if ([401, 403, 404].includes(code)) {
        setDenied(true); setBody(""); setRetry(null); setFeedback(text.unavailable); onDenied?.(code);
      } else if (code === 400) { setRetry(null); setFeedback(text.invalid); }
      else {
        setFeedback(code === 409 ? text.conflict : code === 429 ? text.rate : text.uncertain);
        if (code !== 409 && code !== 429) onUncertain?.();
      }
    });
    submitting.current = false;
    status.current?.focus();
  }
  return (
    <div className={styles.composer} aria-busy={busy}>
      {!denied && !disabled && !paused && (
        <form onSubmit={event => void send(event)} className={styles.composerForm}>
          <TextField multiline id="message-body" label={text.body} hint={text.hint} dir="auto" rows={3} value={body}
            readOnly={busy || disabled || retry !== null} required maxLength={8000} onChange={event => setBody(event.target.value)} />
          <div>
            <Button type="submit" disabled={!hydrated || disabled || (!canSend && !retry)} pending={busy}>
              {busy ? text.working : retry ? text.retrySend : text.send}
            </Button>
          </div>
        </form>
      )}
      {paused && !denied && <Button variant="secondary" disabled={busy} onClick={() => void resume()}>{text.refresh}</Button>}
      <p role="status" ref={status} tabIndex={-1} id="message-status" className={styles.composerStatus}>{feedback}</p>
    </div>
  );
}
