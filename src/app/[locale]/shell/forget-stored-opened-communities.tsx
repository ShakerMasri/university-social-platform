"use client";
import { useEffect } from "react";
import { deleteStoredOpenedCommunities } from "./opened-communities-key";

/**
 * Rendered by the sign-in and verify pages, which show no signed-in user:
 * deletes this tab's stored record of opened communities (an expired or
 * revoked session has no sign-out to clear it) without loading the record's
 * code.
 */
export function ForgetStoredOpenedCommunities() {
  useEffect(() => { deleteStoredOpenedCommunities(); }, []);
  return null;
}
