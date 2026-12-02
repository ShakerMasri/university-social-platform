import type { NextRequest } from "next/server";
import { communityReply, InputError, validInput } from "@/server/communities/http";
import { messagingHTTP } from "@/server/messaging/http";
import { conversationCursorInput } from "@/server/messaging/policy";
import { listConversations } from "@/server/messaging/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Only an optional `after` cursor (conversation id and time of its newest message).
function inboxCursor(request: NextRequest) {
  const keys = [...request.nextUrl.searchParams.keys()];
  if (keys.length > 1 || keys.some(key => key !== "after")) throw new InputError("Invalid cursor");
  const value = request.nextUrl.searchParams.get("after");
  if (value === null) return undefined;
  // Checked here so a malformed cursor is a 400; the service parses it again.
  validInput(() => conversationCursorInput(value));
  return value;
}
export function GET(request: NextRequest) {
  return messagingHTTP(request, async (db, token) => communityReply(await listConversations(db, token, inboxCursor(request))));
}
