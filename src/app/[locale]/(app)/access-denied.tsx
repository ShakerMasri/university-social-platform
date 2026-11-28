import type { Locale } from "@/i18n/locales";
import { uiText } from "@/i18n/ui";
import { ButtonLink } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";

/**
 * The "no access" page state, with the approved wording. Used when the server
 * refuses private or removed content, and for content that does not exist, so
 * the two cases look the same and nothing about the content is revealed.
 */
export function AccessDenied({ locale }: { locale: Locale }) {
  const text = uiText[locale];
  return (
    <div data-access-denied="">
      <ErrorState
        tone="denied"
        headingLevel={1}
        title={text.deniedTitle}
        description={text.deniedBody}
        action={<ButtonLink href={`/${locale}/communities`} prefetch={false}>{text.deniedBack}</ButtonLink>}
      />
    </div>
  );
}
