import type { NextRequest } from "next/server";
import { communityReply, validInput } from "@/server/communities/http";
import { communityId } from "@/server/communities/policy";
import { messagingBody, messagingHTTP } from "@/server/messaging/http";
import { markReadInput, markReadRequestBytes } from "@/server/messaging/policy";
import { markConversationRead } from "@/server/messaging/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Marks the caller's own read time; the response is only the caller's count.
export function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return messagingHTTP(request, async (db, token) => {
    const { id } = await params, body = await messagingBody(request, markReadRequestBytes);
    return communityReply(await markConversationRead(db, token, validInput(() => communityId(id)), validInput(() => markReadInput(body))));
  });
}
