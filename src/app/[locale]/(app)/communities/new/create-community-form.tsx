"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { communityId, communityInput } from "@/server/communities/policy";
import { useHydrated } from "@/app/use-hydrated";
import { announceCommunitiesChanged } from "@/app/[locale]/shell/shell-events";
import { Button, ButtonLink } from "@/ui/components/button";
import { TextField } from "@/ui/components/field";
import styles from "../communities.module.css";

const requestTimeoutMs = 15_000;
type FieldErrors = { name?: string; description?: string };

/** Which field the shared validator refuses, so its message sits next to it. */
function fieldErrors(locale: Locale, name: string, description: string): FieldErrors {
  const text = communityText[locale], errors: FieldErrors = {};
  try { communityInput({ name, description: "", visibility: "PUBLIC" }); } catch { errors.name = text.invalidName; }
  try { communityInput({ name: "x", description, visibility: "PUBLIC" }); } catch { errors.description = text.invalidDescription; }
  return errors;
}

/**
 * The create form. Validation uses the server's own rules first; field
 * errors are shown in place and focus moves to the first invalid field. A
 * second click while sending does nothing, so one submit creates at most one
 * community. On success the new community opens.
 */
export function CreateCommunityForm({ locale }: { locale: Locale }) {
  const text = communityText[locale], router = useRouter(), hydrated = useHydrated();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [errors, setErrors] = useState<FieldErrors>({});
  const [focusRequest, setFocusRequest] = useState<{ target: "name" | "description" | "message"; count: number } | null>(null);
  const sending = useRef(false), created = useRef(false);
  // One retry key per draft (owner decision A3): a retry after a lost
  // response returns the community the first request saved. Kept after
  // success, so nothing can create a second one before navigation.
  const requestId = useRef<string | null>(null);
  const feedback = useRef<HTMLParagraphElement>(null);

  // Focus after React has rendered the message or error, never before.
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.target === "message") feedback.current?.focus();
    else document.getElementById(`community-${focusRequest.target}`)?.focus();
  }, [focusRequest]);
  const focus = (target: "name" | "description" | "message") => setFocusRequest(current => ({ target, count: (current?.count ?? 0) + 1 }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || created.current) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? ""), description = String(data.get("description") ?? "");
    const visibility = data.get("visibility") === "PRIVATE" ? "PRIVATE" : "PUBLIC";
    const found = fieldErrors(locale, name, description);
    setErrors(found); setMessage("");
    if (found.name || found.description) { focus(found.name ? "name" : "description"); return; }
    sending.current = true; setBusy(true);
    requestId.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/communities", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ requestId: requestId.current, name, description, visibility }), signal: AbortSignal.timeout(requestTimeoutMs),
      });
      if (response.ok) {
        const result = await response.json() as { id?: unknown };
        let id: string | undefined;
        try { id = communityId(result.id); } catch { /* Unexpected answer: treated as a failure below. */ }
        if (id) { created.current = true; announceCommunitiesChanged(); router.push(`/${locale}/communities/${id}`); return; }
      }
      // 409: this key already created a community with other details (the
      // draft changed after a lost response). A new key lets the edited
      // draft be created deliberately, after the user has checked.
      // The navigation's "My communities" reloads too, so the community the
      // message points to is listed there (review P3-3).
      if (response.status === 409) { requestId.current = null; announceCommunitiesChanged(); }
      setMessage(response.status === 429 ? text.rate : response.status === 403 ? text.needName : response.status === 409 ? text.createConflict : text.failed);
      focus("message");
    } catch {
      setMessage(text.failed); focus("message");
    } finally {
      sending.current = false; setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} aria-busy={busy} noValidate>
      <TextField id="community-name" name="name" label={text.name} hint={text.nameHint} error={errors.name}
        required dir="auto" maxLength={80} autoComplete="off" disabled={!hydrated} />
      <TextField id="community-description" name="description" label={text.description} hint={text.descriptionHint} error={errors.description}
        multiline rows={4} dir="auto" maxLength={1000} disabled={!hydrated} />
      <fieldset className={styles.choices}>
        <legend className={styles.choicesLegend}>{text.visibility}</legend>
        <label className={styles.choice}>
          <input type="radio" name="visibility" value="PUBLIC" defaultChecked disabled={!hydrated} aria-labelledby="visibility-public-label" aria-describedby="visibility-public-hint" />
          <span id="visibility-public-label" className={styles.choiceLabel}>{text.public}</span>
          <span id="visibility-public-hint" className={styles.choiceHint}>{text.publicHint}</span>
        </label>
        <label className={styles.choice}>
          <input type="radio" name="visibility" value="PRIVATE" disabled={!hydrated} aria-labelledby="visibility-private-label" aria-describedby="visibility-private-hint" />
          <span id="visibility-private-label" className={styles.choiceLabel}>{text.private}</span>
          <span id="visibility-private-hint" className={styles.choiceHint}>{text.privateHint}</span>
        </label>
      </fieldset>
      <p ref={feedback} role="status" tabIndex={-1} className={styles.feedback}>{message}</p>
      <div className={styles.formActions}>
        <ButtonLink href={`/${locale}/communities`} prefetch={false} variant="ghost">{text.cancelCreate}</ButtonLink>
        <Button type="submit" pending={busy} disabled={!hydrated}>{busy ? text.busy : text.create}</Button>
      </div>
    </form>
  );
}
