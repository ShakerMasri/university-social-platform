import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { uiText } from "@/i18n/ui";
import { identityDatabase, requireLocalIdentity } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { CommunityError, readCommunity, readCommunitySummary, listMemberships } from "@/server/communities/service";
import { communityId } from "@/server/communities/policy";
import { listPosts } from "@/server/posts/service";
import { reportOperationalFailure } from "@/server/diagnostics";
import { ButtonLink } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";
import { Tabs } from "@/ui/components/tabs";
import { SearchIcon } from "@/ui/icons";
import { loadViewer } from "@/app/[locale]/shell/viewer";
import { AccessDenied } from "../../access-denied";
import { Composer } from "../../home/composer";
import { RoleBadge, VisibilityBadge } from "../community-card";
import { MembershipButton } from "../membership-button";
import { CommunityPosts } from "./community-posts";
import { CommunityPageVisit } from "./community-page-visit";
import { MembersView } from "./members-view";
import { readCommunityView } from "./community-view";
import { DeniedCommunitySummary } from "./denied-summary";
import styles from "../communities.module.css";

export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;

/**
 * A community: its header, then Posts (composer for members, posts for anyone
 * who may read it) or, for the owner only, Members (`?tab=members`). Older
 * links keep working: `?postAfter=` pages posts and `?after=` opens the
 * members view at that page. Every refusal from the server (private, pending,
 * removed or missing) shows the same "no access" state. On the posts view of a
 * private community only, Discover's summary and a request button follow it
 * (owner decision 2026-11-28); members-view URLs and missing communities show
 * the plain state, and post or notification URLs never show the summary.
 */
export default async function CommunityPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Params> }) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const request = readCommunityView(await searchParams);
  try { communityId(id); } catch { notFound(); }
  if (request.kind === "invalid") notFound();
  if (request.kind === "redirect") redirect(`/${locale}/communities/${id}`);
  const view = request.kind;
  const after = request.kind === "members" ? request.after : undefined, requestsAfter = request.kind === "members" ? request.requestsAfter : undefined;
  const postAfter = request.kind === "posts" ? request.postAfter : undefined;
  const text = communityText[locale];

  type Summary = Awaited<ReturnType<typeof readCommunitySummary>>;
  type Outcome = { status: "ok"; community: Awaited<ReturnType<typeof readCommunity>> } | { status: "denied"; summary: Summary } | { status: "failed" | "stalePosts" };
  let outcome = { status: "failed" } as Outcome;
  let posts: Awaited<ReturnType<typeof listPosts>> | undefined;
  let requests: Awaited<ReturnType<typeof listMemberships>> | undefined, members: typeof requests;
  try {
    const { context } = requireLocalIdentity(await headers()), db = identityDatabase(context), token = (await cookies()).get(sessionCookie)?.value;
    let community: Awaited<ReturnType<typeof readCommunity>>;
    try { community = await readCommunity(db, token, id); }
    catch (error) {
      if (!(error instanceof CommunityError) || error.status !== 404 || view !== "posts") throw error;
      // Refused on its own posts URL: show Discover's summary of a private community, if it exists.
      const summary = await readCommunitySummary(db, token, id);
      outcome = { status: "denied", summary: summary && summary.visibility === "PRIVATE" && !summary.isOwner && summary.membership !== "MEMBER" ? summary : null };
      throw new CommunityError(404);
    }
    if (view === "members") {
      // Owner only, checked again by the server for each list.
      if (!community.isOwner) throw new CommunityError(403);
      [requests, members] = await Promise.all([
        listMemberships(db, token, id, requestsAfter, "PENDING"),
        listMemberships(db, token, id, after, "MEMBER"),
      ]);
    } else {
      try { posts = await listPosts(db, token, id, postAfter); }
      catch (error) {
        // A stale or foreign `postAfter` on a readable community: start from the first page.
        if (postAfter && error instanceof CommunityError && error.status === 404) { outcome = { status: "stalePosts" }; throw error; }
        throw error;
      }
    }
    outcome = { status: "ok", community };
  } catch (error) {
    if (error instanceof CommunityError) {
      if (error.status === 401) redirect(signInPath(locale, `/${locale}/communities/${id}`));
      if (outcome.status !== "denied" && outcome.status !== "stalePosts") {
        outcome = error.status === 403 || error.status === 404 ? { status: "denied", summary: null } : { status: "failed" };
      }
    } else { outcome = { status: "failed" }; reportOperationalFailure("community.page.failed"); }
  }
  if (outcome.status === "stalePosts") redirect(`/${locale}/communities/${id}`);

  if (outcome.status !== "ok") {
    if (outcome.status === "denied") {
      return (
        <div className={styles.page}>
          <AccessDenied locale={locale}>{outcome.summary && <DeniedCommunitySummary locale={locale} community={outcome.summary} />}</AccessDenied>
        </div>
      );
    }
    return (
      <div className={styles.page}>
        <h1 className={styles.heading}>{text.title}</h1>
        <ErrorState title={text.communityFailed} description={text.loadFailedBody} action={<a href={`/${locale}/communities/${id}`}>{uiText[locale].retry}</a>} />
      </div>
    );
  }
  const { community } = outcome;
  const viewer = view === "posts" && community.membership === "MEMBER" ? await loadViewer() : undefined;
  return (
    <div className={styles.page}>
      <p><Link href={`/${locale}/communities`} prefetch={false}>{text.back}</Link></p>
      <header className={styles.communityHeader}>
        <h1 id="community-page-heading" tabIndex={-1} className={styles.heading}><bdi>{community.name}</bdi></h1>
        <div className={styles.badges}>
          <VisibilityBadge locale={locale} visibility={community.visibility} />
          <RoleBadge locale={locale} item={community} />
        </div>
        {community.description && <p dir="auto" className={styles.description}>{community.description}</p>}
        <div className={styles.cardActions}>
          {!community.isOwner && (
            <MembershipButton locale={locale} communityId={id} visibility={community.visibility}
              action={community.membership ? "leave" : "join"} pending={community.membership === "PENDING"} />
          )}
          <ButtonLink href={`/${locale}/search?tab=posts&community=${id}`} prefetch={false} size="compact" icon={<SearchIcon size={16} />}>{text.searchIn}</ButtonLink>
        </div>
      </header>

      {community.isOwner && (
        <Tabs label={text.sectionsLabel} prefetch={false} pendingLabel={text.loadingPage} items={[
          { href: `/${locale}/communities/${id}`, label: text.postsTab, current: view === "posts" },
          { href: `/${locale}/communities/${id}?tab=members`, label: text.membersTab, current: view === "members" },
        ]} />
      )}

      {/* Opening a community records the visit for its "N new" count: members, first page of Posts only. */}
      <CommunityPageVisit communityId={id} loadedAt={view === "posts" && posts && !postAfter && community.membership === "MEMBER" ? posts.loadedAt : undefined} />
      {view === "members" && requests && members
        ? <MembersView locale={locale} communityId={id} requests={requests} members={members} requestsAfter={requestsAfter} membersAfter={after} />
        : posts && (
          <section className={styles.posts} aria-labelledby="posts-heading">
            <h2 id="posts-heading" className="ui-visually-hidden">{text.postsTab}</h2>
            {viewer?.state === "verified"
              ? <Composer key={id} locale={locale} displayName={viewer.displayName} avatarSeed={viewer.avatarSeed} refusalFocus="community-page-heading"
                community={{ id, name: community.name, visibility: community.visibility, isOwner: community.isOwner }} />
              : community.membership !== "MEMBER" && <p className={styles.note}>{text.joinToPost}</p>}
            <CommunityPosts key={`${id}:${postAfter ?? ""}`} locale={locale} communityId={id} initial={posts} />
            <noscript>{posts.next && <p><Link prefetch={false} href={`/${locale}/communities/${id}?postAfter=${posts.next}`}>{text.morePosts}</Link></p>}</noscript>
          </section>
        )}
    </div>
  );
}
