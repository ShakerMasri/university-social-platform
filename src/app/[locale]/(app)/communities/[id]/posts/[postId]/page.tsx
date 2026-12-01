import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import { isLocale } from "@/i18n/locales";
import { postText } from "@/i18n/posts";
import { uiText } from "@/i18n/ui";
import { identityDatabase, requireLocalIdentity } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { communityId } from "@/server/communities/policy";
import { CommunityError } from "@/server/communities/service";
import { readPost } from "@/server/posts/service";
import { listComments } from "@/server/comments/service";
import { notificationTarget } from "@/server/notifications/service";
import { commentText } from "@/i18n/comments";
import { reportOperationalFailure } from "@/server/diagnostics";
import { CommentsList } from "./comments-list";
import { ErrorState } from "@/ui/components/state";
import { AccessDenied } from "../../../../access-denied";
import { PostDetail } from "./post-detail";
import styles from "./post-page.module.css";
import { DiscussionFocus } from "./discussion-focus";
import { archiveCommentTarget } from "@/server/archive/service";
export const dynamic = "force-dynamic";
export default async function PostPage({ params, searchParams }: { params: Promise<{ locale: string; id: string; postId: string }>; searchParams: Promise<{ after?: string; notification?: string; comment?: string }> }) {
  const { locale, id, postId } = await params;
  if (!isLocale(locale)) notFound();
  try { communityId(id); communityId(postId); } catch { notFound(); }
  const query = await searchParams;
  try {
    if (Object.keys(query).some(key => !["after", "notification", "comment"].includes(key)) || [query.after, query.notification, query.comment].filter(value => value !== undefined).length > 1) notFound();
    if (query.after !== undefined) communityId(query.after);
    if (query.notification !== undefined) communityId(query.notification);
    if (query.comment !== undefined) communityId(query.comment);
  } catch { notFound(); }
  let post: Awaited<ReturnType<typeof readPost>> | undefined, comments: Awaited<ReturnType<typeof listComments>> | undefined, status = 503;
  let notificationThread: { rootId: string; replies: Awaited<ReturnType<typeof listComments>> } | undefined;
  let linkedTarget: string | undefined;
  let enabled = false;
  try {
    const { context } = requireLocalIdentity(await headers());
    enabled = true;
    const db = identityDatabase(context), token = (await cookies()).get(sessionCookie)?.value;
    const notification = query.notification ? await notificationTarget(db, token, query.notification) : null;
    if (notification && (notification.communityId !== id || notification.postId !== postId)) throw new CommunityError(404);
    const target = notification ?? (query.comment ? await archiveCommentTarget(db, token, id, postId, query.comment) : null);
    post = await readPost(db, token, id, postId);
    comments = await listComments(db, token, id, postId, query.after, undefined, target?.rootId ?? undefined);
    if (target?.rootId && target.commentId && target.rootId !== target.commentId) {
      notificationThread = { rootId: target.rootId, replies: await listComments(db, token, id, postId, undefined, target.rootId, target.commentId) };
    }
    // The intervening ordinary public reads cannot restore a notification's
    // access after membership removal. Recheck before returning any projection.
    if (query.notification) await notificationTarget(db, token, query.notification);
    if (query.comment) await archiveCommentTarget(db, token, id, postId, query.comment);
    if (target) linkedTarget = target.commentId ? `comment-${target.commentId}` : `post-${postId}`;
  } catch (error) {
    post = undefined;
    if (error instanceof CommunityError) status = error.status;
    else if (enabled) reportOperationalFailure("comments.page.failed");
  }
  // Back to this post after sign-in, with its validated query (safeReturnPath checks it again).
  if (status === 401) redirect(signInPath(locale, `/${locale}/communities/${id}/posts/${postId}${query.after ? `?after=${query.after}` : query.notification ? `?notification=${query.notification}` : query.comment ? `?comment=${query.comment}` : ""}`));
  const back = <p className={styles.back}><Link prefetch={false} href={`/${locale}/communities/${id}`}>{postText[locale].back}</Link></p>;
  // Private, pending, removed and missing all look the same: the plain "no
  // access" state, with nothing about the community or the post (no summary,
  // no join button), so a shared link never reveals what it points to.
  if (!post && (status === 403 || status === 404)) return <div className={styles.page}><AccessDenied locale={locale} /></div>;
  if (!post || !comments) {
    // Retry the same address: the query was validated above.
    const retry = `/${locale}/communities/${id}/posts/${postId}${query.after ? `?after=${query.after}` : query.notification ? `?notification=${query.notification}` : query.comment ? `?comment=${query.comment}` : ""}`;
    return <div className={styles.page}>{back}<ErrorState headingLevel={1} title={postText[locale].loadFailedTitle} description={postText[locale].loadFailedBody} action={<a href={retry}>{uiText[locale].retry}</a>} /></div>;
  }
  return <div className={styles.page}>
    {back}
    <PostDetail locale={locale} post={post} />
    <section className={styles.comments} aria-labelledby="comments-heading">
      <DiscussionFocus linkedTarget={linkedTarget} />
      <h2 id="comments-heading" className={styles.heading} tabIndex={-1}>{commentText[locale].title}</h2>
      <CommentsList key={`${id}:${postId}:${query.after ?? query.notification ?? query.comment ?? ""}`} locale={locale} communityId={id} postId={postId} initial={comments} notificationThread={notificationThread} />
      {(query.after || query.notification || query.comment) && <p><Link prefetch={false} href={`/${locale}/communities/${id}/posts/${postId}`}>{commentText[locale].first}</Link></p>}
      <noscript>{comments.next && <p><Link prefetch={false} href={`/${locale}/communities/${id}/posts/${postId}?after=${comments.next}`}>{commentText[locale].next}</Link></p>}</noscript>
    </section>
  </div>;
}
