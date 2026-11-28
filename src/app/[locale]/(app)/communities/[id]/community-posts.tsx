"use client";
import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { EmptyState } from "@/ui/components/state";
import { CursorList } from "../cursor-list";
import { postPageResponse, type ContentPage, type PostItem } from "../content-data";
import { PostSummaryCard } from "../post-summary-card";
import styles from "../communities.module.css";

/**
 * The community's posts, newest first, through the unchanged posts API and
 * its cursor. Later pages load on scroll or with the button; a refused page
 * (access removed meanwhile) clears the list and re-renders from the server.
 */
export function CommunityPosts({ locale, communityId, initial }: { locale: Locale; communityId: string; initial: ContentPage<PostItem> }) {
  const text = communityText[locale];
  return (
    <CursorList initial={initial} endpoint={`/api/communities/${communityId}/posts`} parsePage={postPageResponse}
      locale={locale} moreLabel={text.morePosts} itemPrefix="post">
      {items => items.length
        ? <div className={styles.list}>{items.map(post => <PostSummaryCard key={post.id} locale={locale} post={post} />)}</div>
        : <EmptyState headingLevel={3} title={text.noPosts} />}
    </CursorList>
  );
}
