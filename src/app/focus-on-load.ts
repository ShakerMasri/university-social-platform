"use client";
import { useCallback, useRef } from "react";
import { useHydrated } from "@/app/use-hydrated";

/**
 * Whether a component may move focus now. During the page's first load
 * (the component was server-rendered and is only now hydrating), links and
 * plain controls already work, so the user may have put focus somewhere
 * before React attached: keep it there, and move focus only if it is still
 * on the page itself. After an in-app change (a new search, tab, filter,
 * page or linked comment) the move always happens.
 */
export function mayMoveFocus(firstLoad: boolean, active: Element | null, body: Element | null) {
  return !firstLoad || active === null || active === body;
}

/**
 * Returns `canMoveFocus(key)` for effects that move focus. `key` identifies
 * the destination (a search signature, a linked comment): while it still
 * equals the key rendered during hydration, the first-load rule applies;
 * once it changes, the page has been used in-app and moves are allowed from
 * then on, even if the key later returns to its first value. Comparing keys
 * instead of counting effect runs keeps React's development double effects
 * from ending the first-load phase early.
 */
export function useFocusOnLoad<Key>(key: Key) {
  const hydrated = useHydrated();
  // The first render decides: false means this component is hydrating server HTML.
  const load = useRef<{ key: Key; active: boolean } | null>(null);
  if (load.current === null) load.current = { key, active: !hydrated };
  return useCallback((current: Key) => {
    const state = load.current!;
    if (state.active && !Object.is(current, state.key)) state.active = false;
    return mayMoveFocus(state.active, document.activeElement, document.body);
  }, []);
}
