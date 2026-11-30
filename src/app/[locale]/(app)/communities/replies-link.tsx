import type { Locale } from "@/i18n/locales";
import { postText } from "@/i18n/posts";
import { ButtonLink } from "@/ui/components/button";
import { ReplyIcon } from "@/ui/icons";

/**
 * The Replies action: icon plus the number of comments on the post, replies
 * included (owner decision 2026-11-29). The accessible name carries the
 * count ("Replies: 3"), so the visible number is hidden from screen readers.
 * On the post page itself (`samePage`) it is a plain link to the comments
 * heading, so the browser's hash change lets DiscussionFocus move focus there.
 */
export function RepliesLink({ locale, href, count, samePage = false }: { locale: Locale; href: string; count: number; samePage?: boolean }) {
  const formatted = new Intl.NumberFormat(locale).format(count);
  return (
    <ButtonLink
      href={href} prefetch={false} plain={samePage} variant="ghost" size="compact" icon={<ReplyIcon size={18} />}
      aria-label={`${postText[locale].replies}: ${formatted}`} data-replies-count={count}
    >
      <span aria-hidden="true">{formatted}</span>
    </ButtonLink>
  );
}
