"use client";
import type { Locale } from "@/i18n/locales";
import { newCountBadge, newCountLabel } from "@/i18n/new-counts";
import { Badge } from "@/ui/components/badge";
import { useOpenedCommunities } from "@/app/[locale]/shell/community-visits-client";

/**
 * "3 new" on a community card (plan C4). The visible text is short; assistive
 * technology hears "3 new posts". Nothing for zero, and nothing when this tab
 * opened the community after the count was read (`countedAt`, server time),
 * so a cached page shown again by Back never brings an old count back.
 */
export function NewCountBadge({ locale, communityId, count, countedAt }: { locale: Locale; communityId: string; count: number; countedAt: number }) {
  const shown = useOpenedCommunities()(communityId, count, countedAt);
  if (shown <= 0) return null;
  return (
    <Badge tone="accent">
      <span aria-hidden="true">{newCountBadge(shown, locale)}</span>
      <span className="ui-visually-hidden">{newCountLabel(shown, locale)}</span>
    </Badge>
  );
}
