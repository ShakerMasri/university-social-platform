"use client";
import { useEffect } from "react";
import { clearOpenedCommunities } from "./community-visits-client";

/**
 * Rendered by the app shell when the session is anonymous or could not be
 * checked. An expired or revoked session has no sign-out to clear this tab's
 * record of opened communities, so it is cleared here: the stored record and
 * this page's copy (owner, 2026-11-29). Sign-in and verify use
 * ForgetStoredOpenedCommunities instead.
 */
export function ForgetOpenedCommunities() {
  useEffect(() => { clearOpenedCommunities(); }, []);
  return null;
}
