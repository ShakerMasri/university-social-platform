import type { NextRequest } from "next/server";
import { communityHTTP, communityReply, InputError } from "@/server/communities/http";
import { listNavCommunities } from "@/server/communities/visits";
import { isLocale } from "@/i18n/locales";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The navigation's "My communities": the signed-in user's own current MEMBER
// communities, alphabetical for `locale`, the first ten with their "N new"
// counts, and the total. Read-only; `locale` is the only parameter.
export function GET(request: NextRequest) {
  return communityHTTP(request, async (db, token) => {
    const keys = [...request.nextUrl.searchParams.keys()];
    const locale = request.nextUrl.searchParams.get("locale");
    if (keys.length !== 1 || keys[0] !== "locale" || !isLocale(locale)) throw new InputError("Invalid input");
    return communityReply({ ok: true, ...await listNavCommunities(db, token, locale) });
  });
}
