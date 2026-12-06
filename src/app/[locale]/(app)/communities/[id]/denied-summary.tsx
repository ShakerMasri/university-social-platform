import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import { Badge } from "@/ui/components/badge";
import { VisibilityBadge, type CommunitySummary } from "../community-card";
import { MembershipButton } from "../membership-button";
import styles from "../communities.module.css";

/**
 * Below "no access" on a private community's own page (owner decision
 * 2026-11-28): only what Discover already shows (name, description,
 * visibility) and a way to ask for access. A pending requester sees "Request
 * pending" instead of the button. Never posts, members, counts or requests.
 * A sent request replaces the button with "Request pending", so focus moves
 * to the summary's heading instead of falling to the page.
 */
export function DeniedCommunitySummary({ locale, community }: { locale: Locale; community: CommunitySummary }) {
  const text = communityText[locale];
  return (
    <section className={styles.deniedSummary} aria-labelledby="denied-community-name" data-denied-summary="">
      <h2 id="denied-community-name" tabIndex={-1} className={styles.cardTitle}><bdi>{community.name}</bdi></h2>
      <div className={styles.badges}><VisibilityBadge locale={locale} visibility={community.visibility} /></div>
      {community.description && <p dir="auto" className={styles.description}>{community.description}</p>}
      <div className={styles.cardActions}>
        {community.membership === "PENDING"
          ? <Badge>{text.pending}</Badge>
          : <MembershipButton locale={locale} communityId={community.id} visibility={community.visibility} action="join" focusAfter="denied-community-name" />}
      </div>
    </section>
  );
}
