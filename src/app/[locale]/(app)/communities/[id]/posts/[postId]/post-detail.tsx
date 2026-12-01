import type { Locale } from "@/i18n/locales";
import { postText } from "@/i18n/posts";
import type { readPost } from "@/server/posts/service";
import type { PostType } from "@/server/posts/policy";
import { Avatar } from "@/ui/components/avatar";
import { Badge, type BadgeTone } from "@/ui/components/badge";
import { formatDateTime } from "@/ui/display-time";
import { VoteControl } from "../../../vote-control";
import { RepliesLink } from "../../../replies-link";
import { ShareMenu } from "../../../share-menu";
import { SaveButton } from "../../../save-button";
import styles from "./post-detail.module.css";

const typeTone: Record<PostType, BadgeTone> = {
  QUESTION: "question", DISCUSSION: "discussion", RESOURCE: "resource", ANNOUNCEMENT: "announcement",
};

/**
 * A post in full on its own page: who wrote it and when, its type, the title
 * as the page heading, the whole text with its line breaks, the resource
 * link, then the actions. Rendered only after the server has read the post
 * for this viewer; it never decides access itself.
 */
export function PostDetail({ locale, post }: { locale: Locale; post: Awaited<ReturnType<typeof readPost>> }) {
  const text = postText[locale];
  const author = post.authorName ?? text.deleted;
  return (
    <article className={styles.post} id={`post-${post.id}`} aria-labelledby={`post-title-${post.id}`} tabIndex={-1}>
      <div className={styles.header}>
        {/* No author id is sent with posts, so the name picks the color. */}
        <Avatar name={author} seed={author} />
        <div className={styles.byline}>
          <bdi className={styles.author}>{author}</bdi>
          <p className={styles.meta}>
            <time dateTime={post.createdAt.toISOString()}>{formatDateTime(post.createdAt, locale)}</time>
          </p>
        </div>
        <Badge tone={typeTone[post.type]} className={styles.type}>{text.types[post.type]}</Badge>
      </div>
      <h1 id={`post-title-${post.id}`} className={styles.title}><bdi>{post.title}</bdi></h1>
      <p dir="auto" className={styles.body} data-content-body="">{post.body}</p>
      {post.resourceUrl && (
        <p className={styles.resource}>
          <span>{text.resource}: </span>
          <a href={post.resourceUrl} target="_blank" rel="noopener noreferrer" dir="ltr">{post.resourceUrl}</a>
        </p>
      )}
      <div className={styles.actions}>
        <VoteControl initial={post.vote} endpoint={`/api/communities/${post.communityId}/posts/${post.id}/vote`} locale={locale} />
        <RepliesLink locale={locale} href="#comments-heading" count={post.commentCount} samePage />
        <SaveButton locale={locale} communityId={post.communityId} postId={post.id} initial={post.saved} describedBy={`post-title-${post.id}`} />
        <ShareMenu locale={locale} communityId={post.communityId} postId={post.id} communityPrivate={post.communityPrivate} describedBy={`post-title-${post.id}`} />
      </div>
    </article>
  );
}
