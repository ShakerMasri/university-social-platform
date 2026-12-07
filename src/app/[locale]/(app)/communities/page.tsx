import Form from "next/form";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale, type Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { searchText } from "@/i18n/search";
import { uiText } from "@/i18n/ui";
import { requireLocalIdentity, identityDatabase } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { discoverCommunities, CommunityError } from "@/server/communities/service";
import { listMemberCommunitiesWithNewCounts } from "@/server/communities/visits";
import { communityId } from "@/server/communities/policy";
import { reportOperationalFailure } from "@/server/diagnostics";
import { Button, ButtonLink } from "@/ui/components/button";
import { TextField } from "@/ui/components/field";
import { EmptyState, ErrorState } from "@/ui/components/state";
import { PlusIcon, SearchIcon } from "@/ui/icons";
import { sortCommunities, type MemberCommunity } from "../home/member-communities";
import { CommunityCard, type CommunitySummary } from "./community-card";
import { NewCountBadge } from "./new-count-badge";
import { AnnounceCommunityCounts } from "./announce-counts";
import styles from "./communities.module.css";

export const dynamic = "force-dynamic";

/** "Your communities" shows this many before "Show all". */
const yoursPreviewSize = 20;

type Loaded<T> = { status: "ok"; value: T } | { status: "failed" } | { status: "signedOut" } | { status: "notFound" };
async function load<T>(run: () => Promise<T>): Promise<Loaded<T>> {
  try { return { status: "ok", value: await run() }; }
  catch (error) {
    if (error instanceof CommunityError) return { status: error.status === 401 ? "signedOut" : error.status === 404 ? "notFound" : "failed" };
    reportOperationalFailure("communities.page.failed");
    return { status: "failed" };
  }
}

/**
 * Communities: a search field (opens the search Communities tab), "Create
 * community" (its own page), the viewer's MEMBER communities with their
 * "N new" counts (plan C4; the navigation's "See all" lands here), then Discover:
 * every community, newest first, 20 per page, exactly the projection the
 * discovery API returns.
 */
export default async function Communities({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ after?: string | string[] }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = communityText[locale], { after } = await searchParams;
  if (Array.isArray(after)) notFound();
  if (after !== undefined) { try { communityId(after); } catch { notFound(); } }

  let context: { db: ReturnType<typeof identityDatabase>; token: string | undefined } | undefined;
  try {
    const identity = requireLocalIdentity(await headers());
    context = { db: identityDatabase(identity.context), token: (await cookies()).get(sessionCookie)?.value };
  } catch { reportOperationalFailure("communities.page.failed"); }
  const [discovery, yours] = context ? await Promise.all([
    load(() => discoverCommunities(context.db, context.token, after)),
    after === undefined ? load(() => listMemberCommunitiesWithNewCounts(context.db, context.token)) : Promise.resolve(undefined),
  ]) : [{ status: "failed" } as const, undefined];
  if (discovery.status === "signedOut" || yours?.status === "signedOut") redirect(signInPath(locale, `/${locale}/communities`));
  if (discovery.status === "notFound") notFound();

  const listing = discovery.status === "ok" ? discovery.value : undefined;
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1 className={styles.heading}>{text.title}</h1>
        <p className={styles.intro}>{text.intro}</p>
        {/* Search and create need a working session; the failure state below explains the rest. */}
        {listing && <div className={styles.headerActions}>
          <Form action={`/${locale}/search`} className={styles.searchForm} role="search" aria-label={text.searchLabel}>
            <input type="hidden" name="tab" value="communities" />
            <div className={styles.searchField}>
              <TextField id="community-search" name="q" type="search" label={text.searchLabel} maxLength={80}
                enterKeyHint="search" autoComplete="off" className={styles.searchInput} />
            </div>
            <Button type="submit" variant="secondary" icon={<SearchIcon size={18} />}>{searchText[locale].submit}</Button>
          </Form>
          {listing?.canCreate && (
            <ButtonLink href={`/${locale}/communities/new`} variant="primary" prefetch={false} icon={<PlusIcon size={18} />}>{text.create}</ButtonLink>
          )}
        </div>}
        {listing && !listing.canCreate && (
          <p className={styles.note}><span>{text.needName}</span> <a href={`/${locale}/profile`}>{text.addName}</a></p>
        )}
      </header>

      {yours && <YourCommunities locale={locale} loaded={yours} />}

      <section className={styles.section} aria-labelledby="discover-heading">
        <h2 id="discover-heading" className={styles.sectionHeading}>{text.discover}</h2>
        {!listing
          ? <ErrorState title={text.listFailed} description={text.loadFailedBody} action={<ButtonLink href={`/${locale}/communities${after ? `?after=${after}` : ""}`} prefetch={false}>{uiText[locale].retry}</ButtonLink>} />
          : listing.items.length === 0
            ? <EmptyState title={text.discoverEmpty} description={after ? undefined : text.discoverEmptyHint} />
            : <ul className={styles.list}>
              {listing.items.map((item) => <li key={item.id}><CommunityCard locale={locale} item={item} idPrefix="discover" /></li>)}
            </ul>}
        {listing && (after || listing.next) && (
          <div className={styles.pager}>
            {after && <ButtonLink href={`/${locale}/communities`} prefetch={false}>{text.firstPage}</ButtonLink>}
            {listing.next && <ButtonLink href={`/${locale}/communities?after=${listing.next}`} prefetch={false} variant="primary">{text.next}</ButtonLink>}
          </div>
        )}
      </section>
    </div>
  );
}

type CountedCommunity = MemberCommunity & { newCount: number };

function YourCommunities({ locale, loaded }: { locale: Locale; loaded: Loaded<{ items: CountedCommunity[]; countedAt: number }> }) {
  const text = communityText[locale];
  const summary = ({ id, name, visibility, isOwner }: CountedCommunity): CommunitySummary => ({ id, name, visibility, isOwner, description: "", membership: "MEMBER" });
  const items = loaded.status === "ok" ? sortCommunities(loaded.value.items, locale) : [];
  const countedAt = loaded.status === "ok" ? loaded.value.countedAt : 0;
  const card = (item: CountedCommunity) => <li key={item.id}><CommunityCard locale={locale} item={summary(item)} showActions={false} idPrefix="yours"
    newCount={item.newCount > 0 ? <NewCountBadge locale={locale} communityId={item.id} count={item.newCount} countedAt={countedAt} /> : undefined} /></li>;
  return (
    <section className={styles.section} aria-labelledby="yours-heading">
      {loaded.status === "ok" && <AnnounceCommunityCounts counts={Object.fromEntries(items.map(item => [item.id, item.newCount]))} countedAt={countedAt} />}
      <h2 id="yours-heading" className={styles.sectionHeading}>{text.yours}</h2>
      {loaded.status !== "ok"
        ? <ErrorState headingLevel={3} title={text.yoursFailed} description={text.loadFailedBody}
          action={<ButtonLink href={`/${locale}/communities`} prefetch={false}>{uiText[locale].retry}</ButtonLink>} />
        : items.length === 0
          ? <p className={styles.note}>{text.yoursEmpty}</p>
          : <>
            <ul className={styles.list}>{items.slice(0, yoursPreviewSize).map(card)}</ul>
            {items.length > yoursPreviewSize && (
              <details className={styles.more}>
                <summary>{text.showAllYours}</summary>
                <ul className={styles.list}>{items.slice(yoursPreviewSize).map(card)}</ul>
              </details>
            )}
          </>}
    </section>
  );
}
