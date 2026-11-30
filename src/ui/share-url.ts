import { isLocale, type Locale } from "@/i18n/locales";
import { communityId } from "@/server/communities/policy";

/**
 * The link Share copies or hands to the system share sheet: the post's
 * canonical address in the given locale, on the site's own origin. Only the
 * origin of `origin` is used (any path, query or fragment in it is dropped),
 * and the result never has a query or fragment, so no tracking, referral or
 * source parameter can be added (owner rule, 2026-11-30). The link grants no
 * access: the post page checks access as for any other visit.
 */
export function postShareUrl(origin: string, locale: Locale, communityValue: string, postValue: string): string {
  if (!isLocale(locale)) throw new Error("Invalid share locale");
  const base = new URL(origin);
  if (base.protocol !== "https:" && base.protocol !== "http:") throw new Error("Invalid share origin");
  const url = new URL(`/${locale}/communities/${communityId(communityValue)}/posts/${communityId(postValue)}`, base.origin);
  if (url.search || url.hash || url.origin !== base.origin) throw new Error("Invalid share URL");
  return url.href;
}
