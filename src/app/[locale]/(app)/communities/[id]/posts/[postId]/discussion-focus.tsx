"use client";
import { useEffect } from "react";

// Only explicit discussion destinations move focus. Ordinary page loads and
// the site's skip link retain their existing browser behavior.
export function DiscussionFocus({ linkedTarget }: { linkedTarget?: string }) {
  useEffect(() => {
    const comments = () => {
      if (window.location.hash === "#comments-heading") document.getElementById("comments-heading")?.focus();
    };
    const frame = requestAnimationFrame(() => {
      if (window.location.hash === "#comments-heading") comments();
      else if (linkedTarget && !window.location.hash) document.getElementById(linkedTarget)?.focus();
    });
    window.addEventListener("hashchange", comments);
    // Activating a link to the heading while the address already ends in
    // #comments-heading changes nothing, so no hashchange fires: focus it here.
    const repeat = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href="#comments-heading"]') : null;
      if (link && window.location.hash === "#comments-heading") requestAnimationFrame(comments);
    };
    document.addEventListener("click", repeat);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", comments); document.removeEventListener("click", repeat); };
  }, [linkedTarget]);
  return null;
}
