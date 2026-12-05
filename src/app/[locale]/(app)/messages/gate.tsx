import { redirect } from "next/navigation";
import { signInPath } from "@/server/identity/return-path";
import type { Locale } from "@/i18n/locales";
import { messagingText } from "@/i18n/messaging";
import { uiText } from "@/i18n/ui";
import { shellText } from "@/i18n/shell";
import { ButtonLink } from "@/ui/components/button";
import { ErrorState } from "@/ui/components/state";
import { loadMessagingScope } from "./scope";

/**
 * The page-level answer when messaging is not available: sign in (keeping the
 * exact page to return to), save a profile first, or a failure with Retry.
 * Returns the scope when messaging is available.
 */
export async function messagingGate(locale: Locale, path: string) {
  const result = await loadMessagingScope();
  if (result.scope !== null) return { scope: result.scope, denied: null };
  if (result.status === 401) redirect(signInPath(locale, path));
  const text = messagingText[locale];
  const denied = result.status === 403
    ? <ErrorState tone="denied" title={text.setup} action={<ButtonLink href={`/${locale}/profile`}>{shellText[locale].profileSettings}</ButtonLink>} />
    : <ErrorState title={result.status === 429 ? text.rate : text.failed}
      action={result.status === 429 ? undefined : <ButtonLink href={path} prefetch={false}>{uiText[locale].retry}</ButtonLink>} />;
  return { scope: null, denied };
}
