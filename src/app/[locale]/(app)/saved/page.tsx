import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { savedListText } from "@/i18n/saved";
import { ErrorState } from "@/ui/components/state";
import { loadFeedViewer } from "../feed/feed-viewer";
import { FeedList } from "../feed/list";

export const dynamic = "force-dynamic";

/**
 * The viewer's saved posts (plan C3), newest saved first. The list loads in
 * the browser through the same checked list as the Home feed, so a changed
 * account or lost access clears it. The page takes no query.
 */
export default async function SavedPage({ params, searchParams }: {
  params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale) || Object.keys(await searchParams).length) notFound();
  const text = savedListText[locale];
  const viewer = await loadFeedViewer();
  if (viewer.state === "signed-out") redirect(signInPath(locale, `/${locale}/saved`));
  return (
    <>
      <h1>{text.title}</h1>
      {viewer.state === "ready"
        ? <FeedList locale={locale} viewer={viewer.viewer} kind="saved" />
        : <ErrorState headingLevel={2} title={text.failed} action={<a href={`/${locale}/saved`}>{text.retry}</a>} />}
    </>
  );
}
