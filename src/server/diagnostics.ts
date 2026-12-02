import "server-only";

export type OperationalEvent =
  | "feed.http.failed"
  | "feed.page.failed"
  | "saved.http.failed"
  | "identity.http.get_failed"
  | "identity.http.post_failed"
  | "identity.delivery_failed"
  | "identity.home.failed"
  | "communities.http.failed"
  | "comments.page.failed"
  | "notifications.page.failed"
  | "archive.page.failed"
  | "archive.http.failed"
  | "profiles.http.failed"
  | "profiles.page.failed"
  | "messaging.http.failed"
  | "messaging.page.failed"
  | "shell.viewer.failed"
  | "shell.notifications.failed"
  | "shell.messages.failed"
  | "search.page.failed"
  | "communities.page.failed"
  | "community.page.failed";

// Fixed event names identify the failing boundary. Never accept an Error,
// request, URL, headers, query, user identifier or provider-supplied message.
// stderr belongs to the local operator; do not publish it as an app endpoint.
export function reportOperationalFailure(event: OperationalEvent) {
  console.error(JSON.stringify({ level: "error", event }));
}
