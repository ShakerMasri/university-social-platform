import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { authorized, CommunityError } from "@/server/communities/service";
import { identityDatabase, requireLocalIdentity } from "@/server/identity/local";
import { sessionCookie } from "@/server/identity/policy";
import { reportOperationalFailure } from "@/server/diagnostics";

/**
 * The signed-in user's messaging scope (their own directory id), or why there
 * is none: 401 no session, 403 no saved profile, 503 failure. Memoized per
 * request, so the messages layout and its page share one read.
 */
export const loadMessagingScope = cache(async function loadMessagingScope(): Promise<{ scope: string } | { scope: null; status: number }> {
  let enabled = false;
  try {
    const { context } = requireLocalIdentity(await headers()); enabled = true;
    const scope = await authorized(identityDatabase(context), (await cookies()).get(sessionCookie)?.value, async (tx, actor) =>
      (await tx.profile.findUniqueOrThrow({ where: { userId: actor }, select: { directoryId: true } })).directoryId, true);
    return { scope };
  } catch (error) {
    if (error instanceof CommunityError) return { scope: null, status: error.status };
    if (enabled) reportOperationalFailure("messaging.page.failed");
    return { scope: null, status: 503 };
  }
});
