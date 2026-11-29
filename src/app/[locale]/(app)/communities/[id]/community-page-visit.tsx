"use client";
import { useEffect } from "react";
import { enterCommunityPage } from "@/app/[locale]/shell/community-visits-client";

/**
 * Tells this tab that a community's page is on screen (plan C4). With
 * `loadedAt` (the database time its posts list was read; given only for a
 * member on the first page of Posts), the visit is sent as of that list if the
 * tab was not already on this community's page: never for older-posts pages
 * or for switching between Posts and Members (review P3-3). Rendered just
 * before the posts list; the page gives `loadedAt` only when the posts loaded,
 * so a page whose posts failed never marks. Renders nothing.
 */
export function CommunityPageVisit({ communityId, loadedAt }: { communityId: string; loadedAt?: number }) {
  useEffect(() => { enterCommunityPage(communityId, loadedAt); }, [communityId, loadedAt]);
  return null;
}
