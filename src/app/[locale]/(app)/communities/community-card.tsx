import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { Badge } from "@/ui/components/badge";
import { excerpt } from "@/ui/excerpt";
import { GlobeIcon, LockIcon } from "@/ui/icons";
import { MembershipButton } from "./membership-button";
import styles from "./communities.module.css";

/** The discovery projection: what Discover and community search may show. */
export type CommunitySummary = {
  id: string; name: string; description: string; visibility: "PUBLIC" | "PRIVATE";
  isOwner: boolean; membership: "PENDING" | "MEMBER" | null;
};

/** The viewer may open the community page: public, or they are a member or the owner. */
export function canOpenCommunity(item: Pick<CommunitySummary, "visibility" | "isOwner" | "membership">) {
  return item.visibility === "PUBLIC" || item.isOwner || item.membership === "MEMBER";
}

export function VisibilityBadge({ locale, visibility }: { locale: Locale; visibility: "PUBLIC" | "PRIVATE" }) {
  const text = communityText[locale];
  return visibility === "PUBLIC"
    ? <Badge icon={<GlobeIcon size={14} />}>{text.public}</Badge>
    : <Badge icon={<LockIcon size={14} />}>{text.private}</Badge>;
}

export function RoleBadge({ locale, item }: { locale: Locale; item: Pick<CommunitySummary, "isOwner" | "membership"> }) {
  const text = communityText[locale];
  if (item.isOwner) return <Badge tone="accent">{text.owner}</Badge>;
  if (item.membership === "MEMBER") return <Badge tone="accent">{text.joined}</Badge>;
  if (item.membership === "PENDING") return <Badge>{text.pending}</Badge>;
  return null;
}

/**
 * A community in a list (Discover, Your communities, search results). The
 * name links to the page only when the viewer may read it; otherwise it is
 * plain text and the card offers "Request to join".
 *
 * `newCount` (part (a), plan C4): the "N new" badge goes in the header row
 * after the role badge, rendered only when given. Nothing else changes.
 */
export function CommunityCard({ locale, item, headingLevel = 3, newCount, showActions = true, idPrefix = "community" }: {
  locale: Locale; item: CommunitySummary; headingLevel?: 2 | 3 | 4; newCount?: ReactNode; showActions?: boolean;
  /** Distinct per list, so a community shown in two lists on one page never repeats an id. */
  idPrefix?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  const titleId = `${idPrefix}-title-${item.id}`;
  const open = canOpenCommunity(item);
  return (
    <article className={styles.card} aria-labelledby={titleId} data-community-card={item.id}>
      <div className={styles.cardHeader}>
        <Heading id={titleId} className={styles.cardTitle}>
          {open
            ? <Link prefetch={false} href={`/${locale}/communities/${item.id}`}><bdi>{item.name}</bdi></Link>
            : <bdi>{item.name}</bdi>}
        </Heading>
        <div className={styles.badges}>
          <VisibilityBadge locale={locale} visibility={item.visibility} />
          <RoleBadge locale={locale} item={item} />
          {newCount}
        </div>
      </div>
      {item.description && <p dir="auto" className={styles.cardDescription}>{excerpt(item.description)}</p>}
      {showActions && !item.isOwner && (
        <div className={styles.cardActions}>
          <MembershipButton locale={locale} communityId={item.id} visibility={item.visibility}
            action={item.membership ? "leave" : "join"} pending={item.membership === "PENDING"} subject={item.name} />
        </div>
      )}
    </article>
  );
}
