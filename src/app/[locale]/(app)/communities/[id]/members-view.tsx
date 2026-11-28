import type { Locale } from "@/i18n/locales";
import { communityText } from "@/i18n/communities";
import type { listMemberships } from "@/server/communities/service";
import { Avatar } from "@/ui/components/avatar";
import { Badge } from "@/ui/components/badge";
import { ButtonLink } from "@/ui/components/button";
import { MembershipButton } from "../membership-button";
import styles from "../communities.module.css";

type MemberPage = Awaited<ReturnType<typeof listMemberships>>;
type Member = MemberPage["items"][number];
export const requestsHeadingId = "requests-heading";
export const membersHeadingId = "members-heading";

/**
 * The owner's members view (owner decision B2): pending join requests first,
 * then approved members, each paged by its own cursor. The page renders this
 * only after the server confirmed the viewer owns the community. Each row
 * shows the user id too, so people without a display name, or with the same
 * one, stay distinguishable, and every action's accessible name includes it.
 */
export function MembersView({ locale, communityId, requests, members, requestsAfter, membersAfter }: {
  locale: Locale; communityId: string; requests: MemberPage; members: MemberPage; requestsAfter?: string; membersAfter?: string;
}) {
  const text = communityText[locale];
  const href = (cursors: { requestsAfter?: string; after?: string }) => {
    const params = new URLSearchParams({ tab: "members" });
    if (cursors.requestsAfter) params.set("requestsAfter", cursors.requestsAfter);
    if (cursors.after) params.set("after", cursors.after);
    return `/${locale}/communities/${communityId}?${params}`;
  };
  return (
    <>
      <section className={styles.section} aria-labelledby={requestsHeadingId} data-members-section="requests">
        <h2 id={requestsHeadingId} tabIndex={-1} className={styles.sectionHeading}>{text.requests}</h2>
        {requests.items.length === 0
          ? <p className={styles.note}>{text.noRequests}</p>
          : <ul className={styles.list}>{requests.items.map(row => <li key={row.userId}><MemberRow locale={locale} communityId={communityId} row={row} /></li>)}</ul>}
        {(requestsAfter || requests.next) && (
          <div className={styles.pager}>
            {requestsAfter && <ButtonLink href={href({ after: membersAfter })} prefetch={false}>{text.firstPage}</ButtonLink>}
            {requests.next && <ButtonLink href={href({ requestsAfter: requests.next, after: membersAfter })} prefetch={false}>{text.nextRequests}</ButtonLink>}
          </div>
        )}
      </section>
      <section className={styles.section} aria-labelledby={membersHeadingId} data-members-section="members">
        <h2 id={membersHeadingId} tabIndex={-1} className={styles.sectionHeading}>{text.membersList}</h2>
        {members.items.length === 0
          ? <p className={styles.note}>{text.noMemberRows}</p>
          : <ul className={styles.list}>{members.items.map(row => <li key={row.userId}><MemberRow locale={locale} communityId={communityId} row={row} /></li>)}</ul>}
        {(membersAfter || members.next) && (
          <div className={styles.pager}>
            {membersAfter && <ButtonLink href={href({ requestsAfter })} prefetch={false}>{text.firstPage}</ButtonLink>}
            {members.next && <ButtonLink href={href({ requestsAfter, after: members.next })} prefetch={false}>{text.nextMembers}</ButtonLink>}
          </div>
        )}
      </section>
    </>
  );
}

function MemberRow({ locale, communityId, row }: { locale: Locale; communityId: string; row: Member }) {
  const text = communityText[locale];
  const name = row.displayName ?? text.noDisplayName;
  const pending = row.status === "PENDING";
  const subject = `${text.userId}: ${row.userId}`;
  return (
    <div className={styles.memberRow} data-member-row={row.userId}>
      <Avatar name={name} seed={row.userId} />
      <div className={styles.memberInfo}>
        <bdi className={styles.memberName}>{name}</bdi>
        <span className={styles.memberId}>{text.userId}: <bdi dir="ltr">{row.userId}</bdi></span>
      </div>
      {row.isOwner ? <Badge tone="accent">{text.owner}</Badge> : pending ? <Badge>{text.pending}</Badge> : null}
      {!row.isOwner && (
        <div className={styles.memberActions}>
          {pending && <MembershipButton locale={locale} communityId={communityId} action="approve" userId={row.userId} subject={subject} focusAfter={requestsHeadingId} />}
          <MembershipButton locale={locale} communityId={communityId} action="remove" pending={pending} userId={row.userId} subject={subject}
            focusAfter={pending ? requestsHeadingId : membersHeadingId} variant="secondary" />
        </div>
      )}
    </div>
  );
}
