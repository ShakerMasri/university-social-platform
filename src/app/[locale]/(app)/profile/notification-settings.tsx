"use client";
import { useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/locales";
import { notificationText } from "@/i18n/notifications";
import { useHydrated } from "@/app/use-hydrated";
import { Feedback, useFeedback } from "@/ui/components/feedback";
import { notificationPreferences } from "@/server/notifications/policy";
import { Button } from "@/ui/components/button";
import { Card } from "@/ui/components/card";
import { ChoiceField } from "@/ui/components/field";
import styles from "./profile.module.css";

type Preferences = { announcements: boolean; replies: boolean; upvotes: boolean };

/**
 * The viewer's own notification preferences. The server decides whose
 * preferences these are from the session (`notifications/preferences.ts`).
 */
export function NotificationSettings({ locale, initial }: { locale: Locale; initial: Preferences }) {
  const text = notificationText[locale], hydrated = useHydrated(), submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const feedback = useFeedback("notification-feedback");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    const data = notificationPreferences({ announcements: form.has("announcements"), replies: form.has("replies"), upvotes: form.has("upvotes") });
    submitting.current = true; setBusy(true); feedback.clear();
    let saved = false;
    try {
      const response = await fetch("/api/notifications/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store", signal: AbortSignal.timeout(15_000) });
      saved = response.ok;
    } catch { /* Shown below as a failure; the boxes keep the unsaved choice for a retry. */ }
    finally { submitting.current = false; setBusy(false); }
    feedback.show(saved ? text.saved : text.failed, saved ? "success" : "error");
  }
  const choices = [
    { name: "announcements", label: text.announcements },
    { name: "replies", label: text.replies },
    { name: "upvotes", label: text.upvotes },
  ] as const;
  return (
    <Card as="section" padded={false} className={styles.section} aria-labelledby="notification-settings">
      <h2 id="notification-settings" className={styles.sectionHeading}>{text.settings}</h2>
      <form className={styles.form} onSubmit={submit} aria-busy={busy}>
        <div className={styles.choices}>
          {choices.map(({ name, label }) => (
            <ChoiceField key={name} type="checkbox" name={name} label={label} defaultChecked={initial[name]} disabled={!hydrated || busy} />
          ))}
        </div>
        <Button type="submit" variant="primary" className={styles.submit} disabled={!hydrated} pending={busy}>{busy ? text.saving : text.save}</Button>
      </form>
      <Feedback id={feedback.id} message={feedback.message} tone={feedback.tone} />
    </Card>
  );
}
