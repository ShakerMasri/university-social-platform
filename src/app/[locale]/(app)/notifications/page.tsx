import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { notificationText } from "@/i18n/notifications";
import { uiText } from "@/i18n/ui";
import { identityDatabase, requireLocalIdentity } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { CommunityError } from "@/server/communities/service";
import { listNotifications } from "@/server/notifications/service";
import { reportOperationalFailure } from "@/server/diagnostics";
import { ButtonLink } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";
import { NotificationsList } from "./notifications-list";
import styles from "./notifications.module.css";

export const dynamic = "force-dynamic";

/**
 * The viewer's notifications. The first page renders on the server under the
 * same owner and membership checks as /api/notifications; signed-out viewers
 * go to sign-in and come back here.
 */
export default async function Notifications({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; if (!isLocale(locale)) notFound();
  const text = notificationText[locale];
  let data: Awaited<ReturnType<typeof listNotifications>> | undefined, status = 503, enabled = false;
  try {
    const { context } = requireLocalIdentity(await headers()); enabled = true;
    data = await listNotifications(identityDatabase(context), (await cookies()).get(sessionCookie)?.value);
  } catch (error) {
    if (error instanceof CommunityError) status = error.status;
    else if (enabled) reportOperationalFailure("notifications.page.failed");
  }
  if (status === 401) redirect(signInPath(locale, `/${locale}/notifications`));
  return (
    <div className={styles.page}>
      <h1>{text.title}</h1>
      {data
        ? <NotificationsList locale={locale} initial={data} />
        : (
          // 429 here is the membership limit (over 500 communities): retrying
          // cannot help, so it gets its own message and no Try again.
          <ErrorState
            headingLevel={2}
            tone={status === 403 || status === 404 ? "denied" : "error"}
            title={status === 429 ? text.tooManyCommunities : text.failed}
            action={status === 429 ? undefined : <ButtonLink prefetch={false} href={`/${locale}/notifications`}>{uiText[locale].retry}</ButtonLink>}
          />
        )}
    </div>
  );
}
