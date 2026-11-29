"use client";
import { useEffect } from "react";
import { announceCommunityCounts } from "@/app/[locale]/shell/shell-events";

/**
 * Passes the counts this page read to the navigation's "My communities",
 * with the server time they were read, so both show the same numbers after a
 * client navigation; the navigation ignores a read older than its own (for
 * example a cached page shown again by Back). Renders nothing.
 */
export function AnnounceCommunityCounts({ counts, countedAt }: { counts: Readonly<Record<string, number>>; countedAt: number }) {
  useEffect(() => { announceCommunityCounts(counts, countedAt); }, [counts, countedAt]);
  return null;
}
