import type { NextRequest } from "next/server";
import { communityBody, communityHTTP, communityReply, validInput } from "@/server/communities/http";
import { communityId } from "@/server/communities/policy";
import { savedInput, savedRequestBytes } from "@/server/saved/policy";
import { setSaved } from "@/server/saved/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Desired state: `{ "saved": true | false }`. Safe to repeat (plan C3).
export function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; postId: string }> }) {
  return communityHTTP(request, async (db, token) => {
    const { id, postId } = await params, body = await communityBody(request, savedRequestBytes);
    validInput(() => { communityId(id); communityId(postId); savedInput(body); });
    return communityReply({ ok: true, ...await setSaved(db, token, id, postId, body) });
  });
}
