import Link from "next/link";
import type { Locale } from "@/i18n/locales";
import { archiveText } from "@/i18n/archive";
import { peopleText } from "@/i18n/people";
import { postText } from "@/i18n/posts";
import { searchText } from "@/i18n/search";
import { uiText } from "@/i18n/ui";
import { postTypes, type PostType } from "@/server/posts/policy";
import { formatDate } from "@/ui/display-time";
import { serverExcerpt } from "@/ui/excerpt";
import { Avatar } from "@/ui/components/avatar";
import { Badge } from "@/ui/components/badge";
import { ButtonLink } from "@/ui/components/button";
import { EmptyState, ErrorState } from "@/ui/components/state";
import { CommunityCard, type CommunitySummary } from "../communities/community-card";
import type { SearchFailure } from "./search-data";
import styles from "./search.module.css";

export type PostResult = {
  id: string; communityId: string; communityName: string; title: string; type: string;
  createdAt: Date; authorName: string | null; excerpt: string; excerptCut: boolean; commentId: string | null;
};
export type PersonResult = { id: string; displayName: string };
export type CommunityResult = CommunitySummary;
export type SearchKind = "posts" | "people" | "communities";

const typeTone = { QUESTION: "question", DISCUSSION: "discussion", RESOURCE: "resource", ANNOUNCEMENT: "announcement" } as const;
const isPostType = (value: string): value is PostType => (postTypes as readonly string[]).includes(value);

/** One matching post. Stored text renders as text only, never as markup. */
function PostCard({ locale, item, headingLevel }: { locale: Locale; item: PostResult; headingLevel: 3 | 4 }) {
  const posts = postText[locale], text = archiveText[locale];
  const Heading = `h${headingLevel}` as const;
  const href = `/${locale}/communities/${item.communityId}/posts/${item.id}${item.commentId ? `?comment=${item.commentId}` : ""}`;
  return (
    <li className={styles.card} data-search-result="post">
      <p className={styles.meta}>
        {isPostType(item.type) && <Badge tone={typeTone[item.type]}>{posts.types[item.type]}</Badge>}
        <bdi className={styles.community}>{item.communityName}</bdi>
        <span aria-hidden="true">·</span>
        {/* Date with its year, in the display time zone: results span academic years. */}
        <time dateTime={item.createdAt.toISOString()}>{formatDate(item.createdAt, locale)}</time>
      </p>
      <Heading className={styles.title} dir="auto">
        <Link prefetch={false} href={href}>{item.title}</Link>
      </Heading>
      <p className={styles.author}>{posts.attribution} <bdi>{item.authorName ?? posts.deleted}</bdi></p>
      {/* Where the words matched (the post or a comment/reply), then the matching text as a quote. */}
      <div className={styles.match} data-search-match={item.commentId ? "comment" : "post"}>
        <p className={styles.matchLabel}>{item.commentId ? text.commentMatch : text.postMatch}</p>
        <blockquote className={styles.excerpt} dir="auto">{serverExcerpt(item.excerpt, item.excerptCut)}</blockquote>
      </div>
    </li>
  );
}

export function PostResultList({ locale, items, headingLevel = 3 }: { locale: Locale; items: readonly PostResult[]; headingLevel?: 3 | 4 }) {
  return <ul className={styles.list}>{items.map((item) => <PostCard key={item.id} locale={locale} item={item} headingLevel={headingLevel} />)}</ul>;
}

export function PeopleResultList({ locale, items, headingLevel = 3 }: { locale: Locale; items: readonly PersonResult[]; headingLevel?: 3 | 4 }) {
  const Heading = `h${headingLevel}` as const;
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item.id} className={`${styles.card} ${styles.person}`} data-search-result="person">
          <Avatar name={item.displayName} seed={item.id} />
          <Heading className={styles.title} dir="auto">
            <Link prefetch={false} href={`/${locale}/people/${item.id}`}><bdi>{item.displayName}</bdi></Link>
          </Heading>
        </li>
      ))}
    </ul>
  );
}

/** Matching communities, as on Communities: the same card, membership button and visibility. */
export function CommunityResultList({ locale, items, headingLevel = 3 }: { locale: Locale; items: readonly CommunityResult[]; headingLevel?: 3 | 4 }) {
  return (
    <ul className={styles.list}>
      {items.map((item) => <li key={item.id} data-search-result="community"><CommunityCard locale={locale} item={item} headingLevel={headingLevel} /></li>)}
    </ul>
  );
}

/** Why one kind shows no results. Other kinds on the page are unaffected. */
export function KindFailure({ locale, kind, failure, paged, retryHref, headingLevel = 3 }: {
  locale: Locale; kind: SearchKind; failure: SearchFailure; paged: boolean; retryHref: string; headingLevel?: 3 | 4;
}) {
  const search = searchText[locale];
  if (kind === "communities") {
    if (failure === "invalid") return <p className={styles.notice} role="status">{paged ? search.communitiesRestart : search.communitiesInvalid}</p>;
    if (failure === "unavailable") return <ErrorState tone="denied" headingLevel={headingLevel} title={search.communitiesUnavailable} />;
    return (
      <ErrorState
        headingLevel={headingLevel}
        title={failure === "rate" ? search.communitiesRate : search.communitiesFailed}
        action={failure === "failed" ? <ButtonLink href={retryHref} prefetch={false}>{uiText[locale].retry}</ButtonLink> : undefined}
      />
    );
  }
  const text = kind === "posts" ? archiveText[locale] : peopleText[locale];
  if (failure === "invalid") {
    // A cursor from an old or foreign link is "start a new search", not a typo.
    const message = paged ? text.invalid : kind === "posts" ? search.postsInvalid : search.peopleInvalid;
    return <p className={styles.notice} role="status">{message}</p>;
  }
  if (failure === "unavailable") return <ErrorState tone="denied" headingLevel={headingLevel} title={text.unavailable} />;
  return (
    <ErrorState
      headingLevel={headingLevel}
      title={failure === "rate" ? text.rate : text.failed}
      action={failure === "failed" ? <ButtonLink href={retryHref} prefetch={false}>{uiText[locale].retry}</ButtonLink> : undefined}
    />
  );
}

export function KindEmpty({ locale, kind, headingLevel = 3 }: { locale: Locale; kind: SearchKind; headingLevel?: 3 | 4 }) {
  if (kind === "communities") return <EmptyState headingLevel={headingLevel} title={searchText[locale].communitiesEmpty} />;
  if (kind === "posts") return <EmptyState headingLevel={headingLevel} title={archiveText[locale].empty} />;
  return (
    <EmptyState
      headingLevel={headingLevel}
      title={peopleText[locale].empty}
      action={<ButtonLink href={`/${locale}/profile`}>{peopleText[locale].settings}</ButtonLink>}
    />
  );
}
