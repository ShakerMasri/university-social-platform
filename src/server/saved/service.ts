import "server-only";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { authorized, CommunityError, readableCommunities, reserveAttempt, withCommunityPostAccess } from "../communities/service.ts";
import { communityId } from "../communities/policy.ts";
import { validInput } from "../communities/http.ts";
import { feedViewer } from "../feed/policy.ts";
import { postCommentCounts, postProjection, projectPost } from "../posts/service.ts";
import { voteSummaries } from "../votes/service.ts";
import { savedInput, savedListInput, savedPageSize, savedReadBudget, savedWriteBudget } from "./policy.ts";
import { savedCursor, verifySavedCursor } from "./cursor.ts";

/**
 * Save or unsave one post (plan C3), as a desired state that is safe to repeat.
 * Saving is allowed exactly when the viewer can open the post's page right
 * now: the same access check as readPost, called the same way, so every
 * refusal is the post page's 404. Unsaving needs no access check and replies
 * the same whether the row, post or community exists, so it reveals nothing;
 * it only ever deletes the caller's own row.
 */
export async function setSaved(db: PrismaClient, token: unknown, communityValue: unknown, postValue: unknown, input: Record<string, unknown>) {
  const id = communityId(communityValue), postId = communityId(postValue), { saved } = savedInput(input);
  await reserveAttempt(db, token, savedWriteBudget);
  if (!saved) {
    await authorized(db, token, (tx, userId) => tx.savedPost.deleteMany({ where: { userId, postId, post: { communityId: id } } }));
    return { saved: false };
  }
  // The post page's check holds the community's shared lock, which membership
  // removal waits for, so a save and a removal cannot interleave.
  return withCommunityPostAccess(db, token, id, false, async (tx, community, userId) => {
    const post = await tx.post.findFirst({ where: { id: postId, communityId: community.id }, select: { id: true } });
    if (!post) throw new CommunityError(404);
    // A repeated save keeps the first row and its time (ON CONFLICT DO NOTHING).
    await tx.savedPost.createMany({ data: [{ userId, postId }], skipDuplicates: true });
    return { saved: true };
  });
}

// Steps of 21 rows read while filling one page. Hidden rows (posts the viewer
// can no longer open) are skipped, so a page may take more than one step; the
// bound keeps a request small, and the cursor continues where it stopped.
const savedScanSteps = 5;
type SavedRow = { postId: string; createdAt: Date; post: { communityId: string } };

/**
 * The viewer's saved posts, newest saved first, up to 20 per page. A post is
 * listed only when the post page's own access rule lets the viewer open it
 * now (readableCommunities); other rows stay stored and show again when
 * access returns (decision 11). Access is decided under the post page's
 * shared locks, before any post content is read.
 */
export async function listSaved(db: PrismaClient, token: unknown, parameters: URLSearchParams, key: string) {
  const after = validInput(() => savedListInput(parameters));
  await reserveAttempt(db, token, savedReadBudget);
  return authorized(db, token, async (tx, userId) => {
    await tx.$queryRaw`SELECT set_config('statement_timeout', '3000', true)`;
    if (after) {
      try { verifySavedCursor(after.cursor, after.postId, after.savedAt, userId, key); }
      catch { throw new CommunityError(409); }
    }
    const access = new Map<string, { member: boolean } | null>();
    const visible: SavedRow[] = [];
    let position: { postId: string; savedAt: Date } | undefined = after, more = false;
    scan: for (let step = 0; step < savedScanSteps; step++) {
      const rows = await tx.savedPost.findMany({ where: { userId, ...(position ? { OR: [
        { createdAt: { lt: position.savedAt } }, { createdAt: position.savedAt, postId: { lt: position.postId } },
      ] } : {}) }, orderBy: [{ createdAt: "desc" }, { postId: "desc" }], take: savedPageSize + 1,
      select: { postId: true, createdAt: true, post: { select: { communityId: true } } } });
      const unknown = [...new Set(rows.map(row => row.post.communityId))].filter(id => !access.has(id));
      const readable = await readableCommunities(tx, unknown, userId);
      for (const id of unknown) access.set(id, readable.get(id) ?? null);
      for (const row of rows) {
        const shown = Boolean(access.get(row.post.communityId));
        if (shown && visible.length === savedPageSize) { more = true; break scan; }
        if (shown) visible.push(row);
        position = { postId: row.postId, savedAt: row.createdAt };
      }
      if (rows.length <= savedPageSize) break; // No rows after these.
      if (step === savedScanSteps - 1) more = true; // Out of steps with rows left.
    }
    const ids = visible.map(row => row.postId);
    const posts = ids.length ? await tx.post.findMany({ where: { id: { in: ids } },
      select: { ...postProjection, community: { select: { name: true, visibility: true } } } }) : [];
    const byId = new Map(posts.map(row => [row.id, row]));
    const shown = ids.map(postId => byId.get(postId)).filter(row => row !== undefined);
    const votes = await voteSummaries(tx, "post", shown, userId, true);
    const comments = await postCommentCounts(tx, shown.map(row => row.id));
    const items = shown.map(row => {
      const vote = votes.get(row.id)!;
      const member = Boolean(access.get(row.communityId)?.member);
      return { ...projectPost(row, { ...vote, canVote: member && vote.canVote }, comments.get(row.id) ?? 0, true), communityName: row.community.name };
    });
    return { items, next: more && position ? savedCursor(position.postId, position.savedAt, userId, key) : null,
      viewer: feedViewer(userId, key) };
  });
}
