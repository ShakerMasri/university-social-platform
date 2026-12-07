import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { shellText } from "@/i18n/shell";
import { uiText } from "@/i18n/ui";
import { ButtonLink } from "@/ui/components/button";
import { EmptyState, ErrorState } from "@/ui/components/state";
import { loadViewer } from "@/app/[locale]/shell/viewer";
import { CreateCommunityForm } from "./create-community-form";
import styles from "../communities.module.css";

export const dynamic = "force-dynamic";

/**
 * Create a community (owner decision B1: a page of its own, not a dialog).
 * The form posts to the unchanged communities API, which checks the session,
 * the display name, the limits and the budget again.
 */
export default async function NewCommunity({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = communityText[locale];
  const viewer = await loadViewer();
  if (viewer.state === "anonymous") redirect(signInPath(locale, `/${locale}/communities/new`));
  return (
    <div className={styles.page}>
      <p><Link href={`/${locale}/communities`} prefetch={false}>{text.back}</Link></p>
      <header className={styles.pageHeader}>
        <h1 className={styles.heading}>{text.createTitle}</h1>
        <p className={styles.intro}>{text.createIntro}</p>
      </header>
      {viewer.state === "unavailable"
        ? <ErrorState title={shellText[locale].sessionUnavailable} action={<a href={`/${locale}/communities/new`}>{uiText[locale].retry}</a>} />
        : viewer.displayName === null
          ? <EmptyState title={text.needName} action={<ButtonLink href={`/${locale}/profile`} variant="primary" prefetch={false}>{text.addName}</ButtonLink>} />
          : <CreateCommunityForm locale={locale} />}
    </div>
  );
}
