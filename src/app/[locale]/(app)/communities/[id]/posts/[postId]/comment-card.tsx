import type { Locale } from "@/i18n/locales";
import { postText } from "@/i18n/posts";
import { replyText } from "@/i18n/replies";
import { Avatar } from "@/ui/components/avatar";
import { Button } from "@/ui/components/button";
import { formatDateTime } from "@/ui/display-time";
import type { CommentItem } from "../../../content-data";
import { VoteControl } from "../../../vote-control";
import styles from "./discussion.module.css";

/** One comment or reply: who wrote it and when, the text, then the actions. */
export function CommentCard({ locale, comment, communityId, postId, onReply }: { locale: Locale; comment: CommentItem; communityId: string; postId: string; onReply?: (comment: CommentItem) => void }) {
  const author = comment.authorName ?? postText[locale].deleted;
  return <article className={styles.comment} id={`comment-${comment.id}`} aria-label={author} tabIndex={-1}>
    <div className={styles.header}>
      <Avatar name={author} seed={author} size="small" />
      <div className={styles.byline}>
        <bdi className={styles.author}>{author}</bdi>
        <p className={styles.meta}><time dateTime={comment.createdAt.toISOString()}>{formatDateTime(comment.createdAt, locale)}</time></p>
      </div>
    </div>
    {comment.replyToId && <p className={styles.meta}>{replyText[locale].replyingTo}: <bdi>{comment.replyToName ?? postText[locale].deleted}</bdi></p>}
    <p dir="auto" className={styles.body} data-content-body="">{comment.body}</p>
    <div className={styles.actions}>
      <VoteControl initial={comment.vote} endpoint={`/api/communities/${communityId}/posts/${postId}/comments/${comment.id}/vote`} locale={locale} />
      {onReply && <Button variant="ghost" size="compact" onClick={() => onReply(comment)}>{replyText[locale].reply}</Button>}
    </div>
  </article>;
}
