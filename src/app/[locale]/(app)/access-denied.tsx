import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import { uiText } from "@/i18n/ui";
import { ButtonLink } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";
import { FocusRecovery } from "./focus-recovery";

/**
 * The "no access" page state, with the approved wording. Used when the server
 * refuses private or removed content, and for content that does not exist, so
 * the two cases look the same and nothing about the content is revealed.
 * `children` (a private community's own URL only) adds what Discover already
 * shows below the unchanged text.
 */
export function AccessDenied({ locale, children }: { locale: Locale; children?: ReactNode }) {
  const text = uiText[locale];
  return (
    <FocusRecovery data-access-denied="">
      <ErrorState
        tone="denied"
        headingLevel={1}
        title={text.deniedTitle}
        description={text.deniedBody}
        action={<ButtonLink href={`/${locale}/communities`} prefetch={false}>{text.deniedBack}</ButtonLink>}
      />
      {children}
    </FocusRecovery>
  );
}
