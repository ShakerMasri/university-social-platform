import type { NextRequest } from "next/server";
import { communityHTTP, communityReply } from "@/server/communities/http";
import { requireLocalIdentity } from "@/server/identity/local";
import { listSaved } from "@/server/saved/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The viewer's own saved posts that they can read now (plan C3).
export function GET(request: NextRequest) {
  return communityHTTP(request, async (db, token) => {
    const { context } = requireLocalIdentity(request.headers);
    return communityReply({ ok: true, ...await listSaved(db, token, request.nextUrl.searchParams, context.rateKey) });
  }, "saved.http.failed");
}
