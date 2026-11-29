import type { Locale } from "./locales";
import { newPostDisplayLimit } from "../server/communities/policy";
import { formatCount } from "../ui/format-count";

/**
 * "N new" counts and the navigation's "My communities" (plan C4). The Arabic
 * wording puts the number after a colon so it never needs a plural form.
 */
type NewCountText = {
  myCommunities: string; seeAll: string; empty: string; findCommunities: string; failed: string; retry: string;
  loading: string; badge: string; separator: string;
  /** Spoken count for exactly one, then for any other number. */
  labelOne: string; label: string;
};

export const newCountText: Record<Locale, NewCountText> = {
  en: {
    myCommunities: "My communities", seeAll: "See all communities", empty: "You haven't joined a community yet.",
    findCommunities: "Find communities", failed: "Your communities couldn't be loaded.", retry: "Try again",
    loading: "Loading your communities", badge: "{count} new", labelOne: "{count} new post", label: "{count} new posts", separator: ", ",
  },
  ar: {
    myCommunities: "مجتمعاتي", seeAll: "عرض كل المجتمعات", empty: "لم تنضم إلى أي مجتمع بعد.",
    findCommunities: "ابحث عن مجتمعات", failed: "تعذّر تحميل مجتمعاتك.", retry: "حاول مرة أخرى",
    loading: "جارٍ تحميل مجتمعاتك", badge: "جديد: {count}", labelOne: "منشورات جديدة: {count}", label: "منشورات جديدة: {count}", separator: "، ",
  },
};

/** The number as shown: locale digits, "99+" above the display limit, "" for none. */
export function formatNewCount(count: number, locale: Locale) {
  return formatCount(count, locale, newPostDisplayLimit);
}

/** Visible badge text, for example "3 new". */
export function newCountBadge(count: number, locale: Locale) {
  return newCountText[locale].badge.replace("{count}", formatNewCount(count, locale));
}

/** Spoken text for the count, for example "1 new post" or "3 new posts". */
export function newCountLabel(count: number, locale: Locale) {
  const text = newCountText[locale], template = count === 1 ? text.labelOne : text.label;
  return template.replace("{count}", formatNewCount(count, locale));
}
