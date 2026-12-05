import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { identityDatabase, localIdentity, requireLocalIdentity } from "@/server/identity/local";
import { sessionCookie, tokenValid } from "@/server/identity/policy";
import { CommunityError } from "@/server/communities/service";
import { readHeaderState } from "@/server/header-state";
import { reportOperationalFailure } from "@/server/diagnostics";

/**
 * What the header may show about the current visitor. Never carries the email
 * or user id to the client.
 * - anonymous: no valid session (or identity is disabled): show Sign in.
 * - unavailable: the session could not be checked: show neither Sign in nor
 *   account controls, so a database failure never looks like a sign-out.
 * - verified: account controls. `unread` is null when only the notification
 *   count failed; the rest of the header still works. The count is capped
 *   (see unreadCountLimit), so a value above the limit means "more".
 *   `messagesUnread` is the number of unread conversations, the same way:
 *   null when only that count failed, capped at unreadConversationLimit, and 0
 *   without a saved profile (messaging needs one).
 */
export type Viewer =
  | { state: "anonymous" }
  | { state: "unavailable" }
  | { state: "verified"; displayName: string | null; avatarSeed: string; unread: number | null; messagesUnread: number | null };

/**
 * Memoized per request (React cache), so the layout's header and a page that
 * also needs the viewer (Home) share one session read.
 */
export const loadViewer = cache(async function loadViewer(): Promise<Viewer> {
  // Ordinary startup has no installed identity provider, and malformed
  // cookies need no database work.
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!localIdentity() || !tokenValid(token)) return { state: "anonymous" };
  let header: Awaited<ReturnType<typeof readHeaderState>>;
  try {
    // An installed but invalid context is a failure, not a sign-out.
    const db = identityDatabase(requireLocalIdentity(await headers()).context);
    // Read-only, one transaction: no profile is created and nothing is
    // enrolled in People.
    header = await readHeaderState(db, token);
  } catch (error) {
    if (error instanceof CommunityError && error.status === 401) return { state: "anonymous" };
    reportOperationalFailure("shell.viewer.failed");
    return { state: "unavailable" };
  }
  // A count refused by an access rule is not logged; a failed one is.
  if (header.notifications.count === null && header.notifications.failure === "failed") reportOperationalFailure("shell.notifications.failed");
  if (header.messages.count === null && header.messages.failure === "failed") reportOperationalFailure("shell.messages.failed");
  // The suggestion is an opaque, non-identifying label derived on the server;
  // it keeps the avatar color stable when the name changes.
  return { state: "verified", displayName: header.displayName, avatarSeed: header.suggestion,
    unread: header.notifications.count, messagesUnread: header.messages.count };
});
