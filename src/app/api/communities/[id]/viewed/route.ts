import type { NextRequest } from "next/server";
import { communityBody, communityHTTP, communityReply, InputError, validInput } from "@/server/communities/http";
import { communityId, databaseTime } from "@/server/communities/policy";
import { markCommunityViewed } from "@/server/communities/visits";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Marks the community viewed for the signed-in member's "N new" count, as of
// the posts list they saw: body exactly { "loadedAt": <that list's loadedAt> }.
// Same-origin only (checked by communityHTTP). Members only: anyone else is
// refused and nothing is stored. Replies whether the saved time moved forward
// and the database clock after saving (not the stored visit time).
export function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return communityHTTP(request, async (db, token) => {
    const { id } = await params, body = await communityBody(request, 256);
    if (Object.keys(body).length !== 1 || !("loadedAt" in body)) throw new InputError("Invalid input");
    validInput(() => { communityId(id); databaseTime(body.loadedAt); });
    return communityReply({ ok: true, ...await markCommunityViewed(db, token, id, body.loadedAt) });
  });
}
