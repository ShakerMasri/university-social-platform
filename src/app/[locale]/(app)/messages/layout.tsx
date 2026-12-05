import { randomUUID } from "node:crypto";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { loadMessagingScope } from "./scope";
import { MessageInbox } from "./inbox";
import { MessagesPanes } from "./panes";
import styles from "./messages.module.css";

export const dynamic = "force-dynamic";

/**
 * Messages: the inbox and the open conversation side by side on wide screens,
 * one at a time on narrow ones. The inbox lives here, so switching
 * conversations does not reload it. Without messaging access only the page's
 * own answer shows (sign in, save a profile, or a failure).
 */
export default async function MessagesLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params; if (!isLocale(locale)) notFound();
  const access = await loadMessagingScope();
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{messagingText[locale].title}</h1>
      {access.scope
        // A fresh key on each server render: private snapshots are fetched on
        // mount, never restored from a cached payload.
        ? <MessagesPanes inboxLabel={messagingText[locale].loadingInbox} inbox={<MessageInbox key={randomUUID()} locale={locale} scope={access.scope} />}>{children}</MessagesPanes>
        : children}
    </div>
  );
}
