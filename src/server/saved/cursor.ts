import "server-only";
import { timingSafeEqual } from "node:crypto";
import { communityId } from "../communities/policy.ts";
import { keyedDigest } from "../identity/policy.ts";
import { feedViewer } from "../feed/policy.ts";

export function savedCursor(postId: string, savedAt: Date, userId: string, key: string) {
  const viewer = feedViewer(userId, key), id = communityId(postId);
  const signature = keyedDigest(key, JSON.stringify(["m6-saved-v1", viewer, id, savedAt.toISOString()]));
  return `${id}.${savedAt.getTime()}.${signature}`;
}

export function verifySavedCursor(cursor: string, postId: string, savedAt: Date, userId: string, key: string) {
  const expected = savedCursor(postId, savedAt, userId, key);
  if (cursor.length !== expected.length || !timingSafeEqual(Buffer.from(cursor), Buffer.from(expected))) throw new Error("Restart saved list");
}
