"use client";
import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { newCountLabel, newCountText } from "@/i18n/new-counts";
import { newPostDisplayLimit } from "@/server/communities/policy";
import { CountBadge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { navCommunitiesResponse, type NavCommunityList } from "./nav-communities-response";
import { onCommunitiesChanged, onCommunityCounts } from "./shell-events";
import { followPathname, useOpenedCommunities } from "./community-visits-client";
import styles from "./shell.module.css";

/** A shown community with the server time its count was read. */
type Row = NavCommunityList["items"][number] & { countedAt: number };
/**
 * `retry` on a failure: "pending" while Try again is loading, "failed" when
 * that retry failed too. Try again stays in place (busy) meanwhile, so the
 * keyboard focus on it is never lost.
 */
export type NavState = { status: "ok"; items: Row[]; total: number } | { status: "failed"; retry?: "pending" | "failed" } | { status: "loading" };

/**
 * Keep in step with the side navigation's breakpoint in shell.module.css,
 * which hides it at `(width < 48rem)`. Range syntax on both sides leaves no
 * band at fractional zoom widths where neither rule applies.
 */
const wideQuery = "(width >= 48rem)";
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(wideQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const wideNow = () => window.matchMedia(wideQuery).matches;
const wideOnServer = () => false;

const fromList = (list: NavCommunityList): NavState =>
  ({ status: "ok", items: list.items.map(item => ({ ...item, countedAt: list.countedAt })), total: list.total });

/**
 * "My communities" in the desktop navigation (plan C4): the viewer's own
 * MEMBER communities, alphabetical for the page's language, the first ten
 * with their "N new" counts, and "See all" when there are more.
 *
 * Loaded from its read-only route only while the side navigation is shown,
 * like Home's side panel: never on phones, and on widening the window. It
 * reloads when the shell is rendered again on the server (`refreshKey`: a
 * full load or router.refresh(), which membership changes call), never on
 * client page changes (owner A4). Pages say what changed: the Communities
 * page passes on newer counts it read, creating a community reloads the list,
 * and a count read before this tab opened the community is never shown
 * (community-visits-client, review P2-1).
 */
export function NavCommunities({ locale, refreshKey }: { locale: Locale; refreshKey: string }) {
  const pathname = usePathname();
  const wide = useSyncExternalStore(subscribeWide, wideNow, wideOnServer);
  const [state, setState] = useState<NavState>({ status: "loading" });
  const request = useRef<AbortController | null>(null);
  const nav = useRef<HTMLElement>(null), focusAfterRetry = useRef(false);

  // Leaving a community's page ends that visit (any width).
  useEffect(() => { followPathname(pathname); }, [pathname]);

  async function load(showLoading: boolean, retrying = false) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (retrying) setState({ status: "failed", retry: "pending" });
    else if (showLoading) setState({ status: "loading" });
    try {
      const response = await fetch(`/api/communities/mine/new-counts?locale=${locale}`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Communities unavailable");
      const list = navCommunitiesResponse(await response.json());
      if (request.current === controller) setState(fromList(list));
    } catch {
      // A reload that fails keeps the list already shown.
      if (request.current === controller) setState(current => current.status === "ok" && !showLoading ? current : retrying ? { status: "failed", retry: "failed" } : { status: "failed" });
    }
  }
  const reload = useEffectEvent((showLoading: boolean) => { void load(showLoading); });

  // First load when shown, then again after each server render of the shell.
  const loaded = useRef(false);
  useEffect(() => {
    if (!wide) return;
    reload(!loaded.current);
    loaded.current = true;
  }, [wide, refreshKey]);
  useEffect(() => onCommunitiesChanged(() => { if (loaded.current) reload(false); }), []);
  useEffect(() => onCommunityCounts((counts, countedAt) => setState(current => current.status !== "ok" ? current : {
    ...current, items: current.items.map(item => counts.has(item.id) && countedAt > item.countedAt ? { ...item, newCount: counts.get(item.id)!, countedAt } : item),
  })), []);
  useEffect(() => () => request.current?.abort(), []);
  // A successful Try again replaces the button with the list: keep keyboard
  // focus in this navigation, on its first link, instead of the page.
  useEffect(() => {
    if (state.status === "loading" || (state.status === "failed" && state.retry === "pending")) return;
    if (!focusAfterRetry.current) return;
    focusAfterRetry.current = false;
    const active = document.activeElement;
    if (state.status === "ok" && (!active || active === document.body || nav.current?.contains(active))) nav.current?.querySelector<HTMLElement>("a")?.focus();
  }, [state]);

  if (!wide) return null;
  return <NavCommunitiesList locale={locale} state={state} pathname={pathname} listRef={nav}
    onRetry={() => { focusAfterRetry.current = true; void load(true, true); }} />;
}

/** The list's markup for each state. */
export function NavCommunitiesList({ locale, state, pathname, onRetry, listRef }: {
  locale: Locale; state: NavState; pathname: string; onRetry: () => void; listRef?: Ref<HTMLElement>;
}) {
  const text = newCountText[locale], labelId = useId(), shown = useOpenedCommunities();
  const retry = state.status === "failed" ? state.retry : undefined;
  return (
    <nav ref={listRef} aria-labelledby={labelId} className={styles.navCommunities}>
      <p id={labelId} className={styles.navCommunitiesLabel}>{text.myCommunities}</p>
      {state.status === "loading" && <p className={styles.navCommunitiesNote}>{text.loading}</p>}
      {state.status === "failed" && (
        <div className={styles.navCommunitiesNote}>
          <p>{text.failed}</p>
          <Button variant="secondary" size="compact" pending={retry === "pending"} onClick={onRetry}>{text.retry}</Button>
          {/* Announces only what Try again does: loading, then another failure (the text changes each time, so a repeat is heard again). */}
          <p role="status" className="ui-visually-hidden">{retry === "pending" ? text.loading : retry === "failed" ? text.failed : ""}</p>
        </div>
      )}
      {state.status === "ok" && (state.items.length === 0
        ? (
          <div className={styles.navCommunitiesNote}>
            <p>{text.empty}</p>
            <Link prefetch={false} href={`/${locale}/communities`}>{text.findCommunities}</Link>
          </div>
        )
        : <>
          <ul className={styles.navList}>
            {state.items.map(item => {
              const href = `/${locale}/communities/${item.id}`, count = shown(item.id, item.newCount, item.countedAt);
              return (
                <li key={item.id}>
                  {/* With a count, the name is spelled out ("Physics, 3 new posts"); it starts with the visible name. */}
                  <Link prefetch={false} href={href} aria-current={pathname === href ? "page" : undefined} className={styles.navCommunity}
                    aria-label={count > 0 ? `${item.name}${text.separator}${newCountLabel(count, locale)}` : undefined}>
                    <span className={styles.navCommunityName}><bdi>{item.name}</bdi></span>
                    {count > 0 && <CountBadge count={count} locale={locale} cap={newPostDisplayLimit} />}
                  </Link>
                </li>
              );
            })}
          </ul>
          {state.total > state.items.length && (
            <Link prefetch={false} href={`/${locale}/communities#yours-heading`} className={styles.navCommunitiesMore}>{text.seeAll}</Link>
          )}
        </>)}
    </nav>
  );
}
