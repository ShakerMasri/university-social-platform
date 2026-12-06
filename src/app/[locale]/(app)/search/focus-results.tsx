"use client";
import { useEffect } from "react";
import { useFocusOnLoad } from "@/app/focus-on-load";

/**
 * After a search (a new query, tab, filter or page), move focus to the
 * results heading, so keyboard and screen reader users land on the outcome.
 * Opening /search without a query leaves focus alone, and on a full page
 * load focus moves only if the user has not already put it somewhere
 * (`useFocusOnLoad`).
 */
export function FocusResults({ targetId, signature }: { targetId: string; signature: string }) {
  const canMoveFocus = useFocusOnLoad(signature);
  useEffect(() => {
    if (signature && canMoveFocus(signature)) document.getElementById(targetId)?.focus();
  }, [targetId, signature, canMoveFocus]);
  return null;
}
