"use client";
import Link from "next/link";
import Form from "next/form";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { shellText, withUnreadCount } from "@/i18n/shell";
import { useHydrated } from "@/app/use-hydrated";
import { BookmarkIcon, CommunitiesIcon, HomeIcon, MessageIcon, MoreIcon, SearchIcon } from "@/ui/icons";
import { Avatar } from "@/ui/components/avatar";
import { Menu } from "@/ui/components/menu";
import { CountBadge } from "@/ui/components/badge";
import { useToast } from "@/ui/components/toast";
import { postIdentity } from "../identity-client";
import { announceSessionChange, onSessionChange } from "../session-change";
import { onDisplayName, onMessagesUnread } from "./shell-events";
import { clearOpenedCommunities, setOpenedCommunitiesOwner } from "./community-visits-client";
import { NavCommunities } from "./nav-communities";
import styles from "./shell.module.css";

// The More sheet loads on first press (or hover/focus of More).
const loadMoreDialog = () => import("./more-dialog");
const MoreDialog = lazy(loadMoreDialog);

const maxSearchLength = 200;

type Section = "home" | "communities" | "search" | "messages" | "saved";

/** The section a path belongs to, and whether it is that section's own page. */
export function currentSection(pathname: string, locale: Locale): { section: Section | null; exact: boolean } {
  const rest = pathname.startsWith(`/${locale}`) ? pathname.slice(locale.length + 1) : pathname;
  const parts = rest.split("/").filter(Boolean);
  if (parts.length === 0) return { section: "home", exact: true };
  if (parts[0] === "feed") return { section: "home", exact: false };
  if (parts[0] === "communities" || parts[0] === "messages" || parts[0] === "search" || parts[0] === "saved") {
    return { section: parts[0], exact: parts.length === 1 };
  }
  return { section: null, exact: false };
}

function ariaCurrent(pathname: string, locale: Locale, section: Section) {
  const current = currentSection(pathname, locale);
  if (current.section !== section) return undefined;
  return current.exact ? "page" as const : "true" as const;
}

/** Header search: a GET form (next/form navigates client-side once hydrated). */
function SearchForm({ locale, query }: { locale: Locale; query: string }) {
  const text = shellText[locale];
  return (
    <Form role="search" aria-label={text.searchLabel} action={`/${locale}/search`} className={styles.search}>
      <label htmlFor="header-search" className="ui-visually-hidden">{text.searchLabel}</label>
      <input
        key={query} id="header-search" name="q" type="search" defaultValue={query}
        maxLength={maxSearchLength} enterKeyHint="search" autoComplete="off"
        placeholder={text.searchLabel} className={styles.searchInput}
      />
      <button type="submit" className={styles.searchSubmit} aria-label={text.searchSubmit}>
        <SearchIcon size={18} />
      </button>
    </Form>
  );
}

/** Shows the current query while on /search. */
export function HeaderSearch({ locale }: { locale: Locale }) {
  const pathname = usePathname(), params = useSearchParams();
  const query = currentSection(pathname, locale).section === "search" ? params.get("q") ?? "" : "";
  return <SearchForm locale={locale} query={query} />;
}

export function HeaderSearchWithoutQuery({ locale }: { locale: Locale }) {
  return <SearchForm locale={locale} query="" />;
}

function NavLink({ href, label, icon, current, className }: { href: string; label: string; icon: ReactNode; current: "page" | "true" | undefined; className: string }) {
  return (
    <Link prefetch={false} href={href} aria-current={current} className={className}>
      <span className={styles.navIcon}>{icon}</span>
      <span className={styles.navLabel}>{label}</span>
    </Link>
  );
}

/**
 * Messages with its unread badge (plan C6): the server's count on each full
 * page load, then the counts that messaging responses announce. No polling, so
 * it does not change on its own while browsing (known limitation).
 */
function MessagesNavLink({ locale, initialUnread, className }: { locale: Locale; initialUnread: number | null; className: string }) {
  const text = shellText[locale], pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  // A new server render brings a fresh count.
  const [source, setSource] = useState(initialUnread);
  if (source !== initialUnread) { setSource(initialUnread); setUnread(initialUnread); }
  useEffect(() => onMessagesUnread(setUnread), []);
  const count = unread ?? 0;
  return (
    <Link prefetch={false} href={`/${locale}/messages`} aria-current={ariaCurrent(pathname, locale, "messages")} className={className}
      aria-label={count > 0 ? withUnreadCount(text.messagesUnread, count, locale) : undefined}>
      <span className={styles.navIcon}>
        <MessageIcon />
        {count > 0 && <CountBadge count={count} locale={locale} className={styles.navBadge} />}
      </span>
      <span className={styles.navLabel}>{text.messages}</span>
    </Link>
  );
}

/**
 * Desktop navigation on the start side, then "My communities" (plan C4).
 * Room is left for more items later.
 */
export function PrimaryNav({ locale, refreshKey, messagesUnread }: { locale: Locale; refreshKey: string; messagesUnread: number | null }) {
  const text = shellText[locale], pathname = usePathname();
  return (
    <div className={styles.primaryNav}>
      <nav aria-label={text.navigation}>
        <ul className={styles.navList}>
          <li><NavLink href={`/${locale}`} label={text.home} icon={<HomeIcon />} current={ariaCurrent(pathname, locale, "home")} className={styles.navItem} /></li>
          <li><NavLink href={`/${locale}/communities`} label={text.communities} icon={<CommunitiesIcon />} current={ariaCurrent(pathname, locale, "communities")} className={styles.navItem} /></li>
          <li><MessagesNavLink locale={locale} initialUnread={messagesUnread} className={styles.navItem} /></li>
          <li><NavLink href={`/${locale}/saved`} label={text.saved} icon={<BookmarkIcon />} current={ariaCurrent(pathname, locale, "saved")} className={styles.navItem} /></li>
        </ul>
      </nav>
      <NavCommunities locale={locale} refreshKey={refreshKey} />
    </div>
  );
}

/** Mobile bottom bar (decision 5): Home, Communities, Search, Messages, More. */
export function MobileBar({ locale, messagesUnread }: { locale: Locale; messagesUnread: number | null }) {
  const text = shellText[locale], pathname = usePathname(), hydrated = useHydrated();
  const [moreOpen, setMoreOpen] = useState(false);
  // Mounted on first use and kept, so closing returns focus to More.
  const [moreLoaded, setMoreLoaded] = useState(false);
  return (
    <nav aria-label={text.mobileNavigation} className={styles.mobileBar}>
      <ul className={styles.mobileList}>
        <li><NavLink href={`/${locale}`} label={text.home} icon={<HomeIcon />} current={ariaCurrent(pathname, locale, "home")} className={styles.mobileItem} /></li>
        <li><NavLink href={`/${locale}/communities`} label={text.communities} icon={<CommunitiesIcon />} current={ariaCurrent(pathname, locale, "communities")} className={styles.mobileItem} /></li>
        <li><NavLink href={`/${locale}/search`} label={text.search} icon={<SearchIcon />} current={ariaCurrent(pathname, locale, "search")} className={styles.mobileItem} /></li>
        <li><MessagesNavLink locale={locale} initialUnread={messagesUnread} className={styles.mobileItem} /></li>
        <li>
          <button type="button" className={styles.mobileItem} disabled={!hydrated} aria-haspopup="dialog"
            onPointerEnter={() => void loadMoreDialog()} onFocus={() => void loadMoreDialog()}
            onClick={() => { setMoreLoaded(true); setMoreOpen(true); }}>
            <span className={styles.navIcon}><MoreIcon /></span>
            <span className={styles.navLabel}>{text.more}</span>
          </button>
        </li>
      </ul>
      {moreLoaded && (
        <Suspense fallback={null}>
          <MoreDialog locale={locale} open={moreOpen} onClose={() => setMoreOpen(false)} />
        </Suspense>
      )}
    </nav>
  );
}

/** Avatar menu: profile and settings, and sign out. */
export function AccountMenu({ locale, displayName, avatarSeed }: { locale: Locale; displayName: string | null; avatarSeed: string }) {
  const text = shellText[locale], toast = useToast();
  // A name saved on the profile page shows at once; a server render resets it.
  const [name, setName] = useState(displayName);
  const [source, setSource] = useState(displayName);
  if (source !== displayName) { setSource(displayName); setName(displayName); }
  useEffect(() => onDisplayName(setName), []);
  // This tab's record of opened communities belongs to this account only:
  // another account's record is discarded, and signing out anywhere clears it.
  useEffect(() => { setOpenedCommunitiesOwner(avatarSeed); }, [avatarSeed]);
  useEffect(() => onSessionChange(clearOpenedCommunities), []);
  async function signOut() {
    const result = await postIdentity("logout", {});
    if (result.ok) {
      clearOpenedCommunities();
      announceSessionChange();
      window.location.assign(`/${locale}/signin`);
    } else toast.notify(text.signOutFailed, "error");
  }
  return (
    <Menu
      label={text.account}
      icon={<Avatar name={name ?? "?"} seed={avatarSeed} size="small" />}
      items={[
        { kind: "link", label: text.profileSettings, href: `/${locale}/profile` },
        { kind: "separator", key: "account-separator" },
        { kind: "action", label: text.signOut, onSelect: () => void signOut() },
      ]}
    />
  );
}
