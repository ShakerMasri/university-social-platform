import "server-only";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { CommunityError, withCommunityPostAccess } from "../communities/service.ts";
import { communityId } from "../communities/policy.ts";
import { digest } from "../identity/policy.ts";
import { postInput, postPageSize } from "./policy.ts";
import { voteSummaries } from "../votes/service.ts";
import type { VoteSummary } from "../votes/policy.ts";
import { notifyContent } from "../notifications/delivery.ts";
import { savedStates } from "../saved/states.ts";
import { listReadTime, newPostTime, waitForPostTime } from "../communities/clock.ts";

const projection = { id: true, authorId: true, communityId: true, type: true, title: true, body: true, resourceUrl: true,
  createdAt: true, author: { select: { profile: { select: { displayName: true } } } },
  community: { select: { visibility: true } } } as const;
// communityPrivate tells the Share menu to add "Only members can open this
// link". It is sent only with a post the viewer may already read, so it
// reveals nothing new; communities cannot change visibility after creation.
// saved is the viewer's own bookmark state (savedStates), never anyone else's.
function publicPost(row: Prisma.PostGetPayload<{ select: typeof projection }>, vote: VoteSummary, commentCount: number, saved: boolean) {
  return { id: row.id, communityId: row.communityId, type: row.type, title: row.title, body: row.body,
    resourceUrl: row.resourceUrl, createdAt: row.createdAt, authorName: row.author?.profile?.displayName ?? null, vote, commentCount,
    communityPrivate: row.community.visibility === "PRIVATE", saved };
}

// The Replies count on a post card: every comment on the post, replies
// included. Call only with already-authorized, page-bounded posts inside the
// same transaction. Whoever may read a post may read all of its comments
// (listComments uses the same post access), so nothing hidden is counted, and
// the count is bound to these post ids, never other posts. One query per page.
export async function postCommentCounts(tx: Prisma.TransactionClient, postIds: string[]) {
  const counts = new Map<string, number>();
  if (!postIds.length) return counts;
  for (const row of await tx.comment.groupBy({ by: ["postId"], where: { postId: { in: postIds } }, _count: { _all: true } })) counts.set(row.postId, row._count._all);
  return counts;
}

// Shared only by server-authorized post readers; never an access boundary itself.
export { projection as postProjection, publicPost as projectPost };
export function createPost(db: PrismaClient, token: unknown, value: unknown, input: Record<string, unknown>) {
  const { requestId, ...data } = postInput(input);
  return withCommunityPostAccess(db, token, value, true, async (tx, community, userId) => {
    if (data.type === "ANNOUNCEMENT" && community.ownerId !== userId) throw new CommunityError(403);
    // Client retry IDs are scoped to the authenticated actor and target; neither
    // the raw ID nor this opaque key is exposed in post projections or logs.
    const submissionKey = digest(`m3-post:${community.id}:${userId}:${requestId}`);
    const existing = await tx.post.findUnique({ where: { submissionKey } });
    if (existing) {
      if (existing.authorId !== userId || existing.communityId !== community.id || existing.type !== data.type ||
          existing.title !== data.title || existing.body !== data.body || existing.resourceUrl !== data.resourceUrl) throw new CommunityError(409);
      return { id: existing.id };
    }
    // The database clock under the exclusive lock, never the app's (communities/clock.ts).
    const createdAt = await newPostTime(tx);
    const post = await tx.post.create({ data: { ...data, communityId: community.id, authorId: userId, submissionKey, createdAt: new Date(createdAt) }, select: { id: true } });
    if (data.type === "ANNOUNCEMENT") await notifyContent(tx, community.id, userId, post.id, null);
    await waitForPostTime(tx, createdAt);
    return post;
  });
}
export function listPosts(db: PrismaClient, token: unknown, value: unknown, cursor?: unknown) {
  const after = cursor === undefined ? undefined : communityId(cursor);
  return withCommunityPostAccess(db, token, value, false, async (tx, community, userId, membership) => {
    const anchor = after ? await tx.post.findFirst({ where: { id: after, communityId: community.id }, select: { id: true, createdAt: true } }) : null;
    if (after && !anchor) throw new CommunityError(404);
    const rows = await tx.post.findMany({ where: { communityId: community.id, ...(anchor ? { OR: [
      { createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } },
    ] } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: postPageSize + 1, select: projection });
    const visible = rows.slice(0, postPageSize), votes = await voteSummaries(tx, "post", visible, userId, membership);
    const comments = await postCommentCounts(tx, visible.map(row => row.id));
    const saved = await savedStates(tx, visible.map(row => row.id), userId);
    const items = visible.map(row => publicPost(row, votes.get(row.id)!, comments.get(row.id) ?? 0, saved.has(row.id)));
    // Read under the shared lock with the clock post times use (communities/clock.ts):
    // a visit saved with it never hides a post this list could not show (plan C4).
    const loadedAt = await listReadTime(tx);
    return { items, next: rows.length > postPageSize ? items.at(-1)!.id : null, loadedAt,
      canPost: membership && Boolean(await tx.profile.findUnique({ where: { userId }, select: { userId: true } })),
      canAnnounce: community.ownerId === userId };
  });
}
export function readPost(db: PrismaClient, token: unknown, value: unknown, postValue: unknown) {
  const id = communityId(postValue);
  return withCommunityPostAccess(db, token, value, false, async (tx, community, userId, member) => {
    const post = await tx.post.findFirst({ where: { id, communityId: community.id }, select: projection });
    if (!post) throw new CommunityError(404);
    const comments = await postCommentCounts(tx, [post.id]);
    const saved = await savedStates(tx, [post.id], userId);
    return publicPost(post, (await voteSummaries(tx, "post", [post], userId, member)).get(post.id)!, comments.get(post.id) ?? 0, saved.has(post.id));
  });
}
