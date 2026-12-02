import Link from "next/link";
import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { peopleText } from "@/i18n/people";
import { messagingText } from "@/i18n/messaging";
import { uiText } from "@/i18n/ui";
import { communityId } from "@/server/communities/policy";
import { authorized, CommunityError } from "@/server/communities/service";
import { readDirectoryProfile } from "@/server/profiles/service";
import { requireLocalIdentity, identityDatabase } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { reportOperationalFailure } from "@/server/diagnostics";
import { Avatar } from "@/ui/components/avatar";
import { ButtonLink } from "@/ui/components/button";
import { Card } from "@/ui/components/card";
import { ErrorState } from "@/ui/components/state";
import { MessageComposer } from "../../messages/composer";
import styles from "./person.module.css";

export const dynamic = "force-dynamic";

/**
 * A person's directory page. It shows only what `readDirectoryProfile()`
 * returns (directory id and display name), never an email or anything the
 * directory rules hide.
 */
export default async function DirectoryProfilePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params; if (!isLocale(locale)) notFound();
  let directoryId: string;
  try { directoryId = communityId(id); } catch { notFound(); }
  let profile: Awaited<ReturnType<typeof readDirectoryProfile>> | undefined, status = 503, enabled = false;
  let ownDirectoryId: string | null = null;
  try {
    const { context } = requireLocalIdentity(await headers()); enabled = true;
    const db = identityDatabase(context), token = (await cookies()).get(sessionCookie)?.value;
    const found = await readDirectoryProfile(db, token, directoryId);
    ownDirectoryId = await authorized(db, token, async (tx, actor) => (await tx.profile.findUnique({ where: { userId: actor }, select: { directoryId: true } }))?.directoryId ?? null);
    profile = found;
  } catch (error) {
    if (error instanceof CommunityError) status = error.status;
    else if (enabled) reportOperationalFailure("profiles.page.failed");
  }
  if (status === 401) redirect(signInPath(locale, `/${locale}/people/${id}`));
  const text = peopleText[locale], messaging = messagingText[locale];
  const back = <p><Link href={`/${locale}/search?tab=people`} className={styles.back}>{text.back}</Link></p>;

  if (!profile) {
    // 404 covers "no such person" and "not in the directory" alike.
    const retry = status !== 404 && status !== 429
      ? <ButtonLink href={`/${locale}/people/${directoryId}`} prefetch={false}>{uiText[locale].retry}</ButtonLink>
      : undefined;
    return (
      <div className={styles.page}>
        <ErrorState
          headingLevel={1} tone={status === 404 ? "denied" : "error"}
          title={status === 404 ? text.unavailable : status === 429 ? text.rate : text.failed}
          action={retry}
        />
        {back}
      </div>
    );
  }

  const own = ownDirectoryId === profile.id;
  return (
    <div className={styles.page}>
      <Card as="section" padded={false} className={styles.identity} aria-labelledby="person-name">
        <Avatar name={profile.displayName} seed={profile.id} size="large" />
        <div className={styles.identityText}>
          <h1 id="person-name" className={styles.name} dir="auto"><bdi>{profile.displayName}</bdi></h1>
          <p className={styles.notice}>{text.notice}</p>
        </div>
      </Card>
      {own ? (
        <Card padded={false} className={styles.section}>
          <p>{text.own}</p>
          <div><ButtonLink href={`/${locale}/profile`}>{text.settings}</ButtonLink></div>
        </Card>
      ) : (
        <Card as="section" padded={false} className={styles.section} aria-labelledby="contact-heading">
          <h2 id="contact-heading" className={styles.sectionHeading}>{messaging.contact}</h2>
          {ownDirectoryId === null
            ? <p><Link href={`/${locale}/profile`}>{messaging.setup}</Link></p>
            : <MessageComposer key={randomUUID()} locale={locale} scope={ownDirectoryId} endpoint={`/api/people/${profile.id}/messages`} />}
        </Card>
      )}
      {back}
    </div>
  );
}
