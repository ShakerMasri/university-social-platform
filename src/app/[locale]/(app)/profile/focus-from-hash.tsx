"use client";
import { useEffect } from "react";

/**
 * Moves focus to the element with this id when the address ends in `#id`.
 * Chromium already focuses a focusable fragment target on load (checked by
 * removing this, 2026-12-01); this is for browsers that only scroll to it.
 */
export function FocusFromHash({ id }: { id: string }) {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (window.location.hash === `#${id}`) document.getElementById(id)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return null;
}
