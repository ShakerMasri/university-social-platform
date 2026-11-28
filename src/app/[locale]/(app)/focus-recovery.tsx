"use client";
import { useEffect, useRef, type ReactNode } from "react";

// When an action re-renders the page into another state (for example leaving
// a private community turns it into "no access"), the control that had focus
// disappears and focus falls to <body>. The action marks the refresh; the new
// state's heading takes focus only if focus was lost, so ordinary page loads
// and keyboard users who moved on are never disturbed.
const recoveryWindowMs = 10_000;
let markedAt = 0;

/** Call right before a refresh that may replace the focused control. */
export function markFocusRecovery() {
  markedAt = Date.now();
}

/**
 * Wraps a page state. If a marked refresh lost focus, its first h1 (or h2)
 * receives focus once (made focusable with tabindex -1).
 */
export function FocusRecovery({ children, ...props }: { children: ReactNode } & Record<`data-${string}`, string>) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!markedAt || Date.now() - markedAt > recoveryWindowMs) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    markedAt = 0;
    const heading = container.current?.querySelector<HTMLElement>("h1, h2");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, []);
  return <div ref={container} {...props}>{children}</div>;
}
