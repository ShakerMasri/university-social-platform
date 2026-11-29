/**
 * Where this tab's record of opened communities is kept (sessionStorage). On
 * its own, so the sign-in and verify pages can delete the record without
 * loading the record's code.
 */
export const openedCommunitiesStorageKey = "usp:opened-communities";

/** Deletes the stored record, if storage is available. */
export function deleteStoredOpenedCommunities() {
  try { window.sessionStorage.removeItem(openedCommunitiesStorageKey); } catch { /* Storage unavailable. */ }
}
