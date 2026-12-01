import "server-only";
import type { Prisma } from "../../generated/prisma/client.ts";

/**
 * The viewer's own saved state for already-authorized, page-bounded posts,
 * inside the same transaction. One query per page, never one per post. It
 * reads only the viewer's rows, so it says nothing about other users.
 */
export async function savedStates(tx: Prisma.TransactionClient, postIds: string[], userId: string) {
  if (!postIds.length) return new Set<string>();
  const rows = await tx.savedPost.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } });
  return new Set(rows.map(row => row.postId));
}
