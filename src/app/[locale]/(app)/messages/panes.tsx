"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { Skeleton, SkeletonGroup } from "@/ui/components/skeleton";
import styles from "./messages.module.css";

/** Keep in step with the media queries in messages.module.css. */
const wideQuery = "(width >= 64rem)";
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(wideQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const wideNow = () => window.matchMedia(wideQuery).matches;
// Unknown until hydration: neither pane's data is loaded yet.
const wideOnServer = () => null;

/**
 * The inbox beside the open conversation on wide screens, one at a time on
 * narrow ones. The inbox is mounted (and so loads its private list, spending
 * a read) only once it is actually shown: opening a conversation directly on
 * a phone costs one read, not two. Once shown it stays mounted.
 * On narrow screens a pane switch moves focus to the pane now shown, so it
 * never stays on an element that was just hidden.
 */
export function MessagesPanes({ inbox, inboxLabel, children }: { inbox: ReactNode; inboxLabel: string; children: ReactNode }) {
  const open = useSelectedLayoutSegment() !== null;
  const wide = useSyncExternalStore(subscribeWide, wideNow, wideOnServer);
  const shown = wide === true || (wide === false && !open);
  const [inboxNeeded, setInboxNeeded] = useState(false);
  if (shown && !inboxNeeded) setInboxNeeded(true);
  const previous = useRef(open);
  useEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    if (wide !== false) return;
    document.getElementById(open ? "conversation" : "conversations")?.focus();
  }, [open, wide]);
  return (
    <div className={styles.panes} data-open={open ? "thread" : "inbox"}>
      <div className={styles.inboxPane}>
        {inboxNeeded ? inbox : <SkeletonGroup label={inboxLabel}><Skeleton blockSize="4rem" /><Skeleton blockSize="4rem" /></SkeletonGroup>}
      </div>
      <div className={styles.threadPane}>{children}</div>
    </div>
  );
}
