import { isLocale, type Locale } from "../../i18n/locales.ts";

/** Longest return path accepted; longer values are dropped. */
export const returnPathMaxLength = 512;
/** Holds the return path between the sign-in request and its confirmation. */
export const returnPathCookie = "usp_m2_return";
/** Same lifetime as the pending sign-in (owner rule: at most 30 minutes). */
export const returnPathCookieSeconds = 600;

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// Case-insensitive: the post page accepts upper-case ids too.
const postPage = new RegExp(`^/(?:en|ar)/communities/${uuid}/posts/${uuid}$`, "i");
const postPageQuery = new RegExp(`^\\?(?:after|notification|comment)=${uuid}$`, "i");
// The pages a return path must never lead back to (sign-in loops).
const identitySegments = new Set(["signin", "verify"]);
const placeholderOrigin = "https://return-path.invalid";
// Control characters, whitespace (including no-break space) and line or
// paragraph separators, which browsers strip or rewrite inside URLs.
function hasUnsafeCharacter(value: string) {
  for (const character of value) {
    const code = character.codePointAt(0)!;
    if (code <= 0x20 || (code >= 0x7f && code <= 0xa0) || code === 0x2028 || code === 0x2029) return true;
  }
  return false;
}

/**
 * The one check for a "return after sign-in" path (owner rules, 2026-11-30),
 * used wherever the path is set or read: the sign-in redirect, the sign-in
 * page, the request API, the confirm API and the profile welcome step.
 * Returns the path to use, or null to fall back to the normal landing page.
 *
 * Accepts only a same-site path inside one of the app's locales. The rules
 * overlap on purpose (the URL comparison also catches most rewrites), and
 * each is tested with inputs that it alone refuses where such inputs exist:
 * - a string of at most `returnPathMaxLength` characters;
 * - no control characters or whitespace, no backslash, no `@`, no fragment;
 * - no `//` anywhere (protocol-relative and empty-segment paths);
 * - no encoded slash, backslash or dot (`%2f`, `%5c`, `%2e`);
 * - starts with `/en/`, `/ar/`, or is exactly `/en` or `/ar`;
 * - no `.` or `..` segment (the URL parser must not rewrite the path);
 * - resolves to the same origin, with the same path, against a placeholder;
 * - not the sign-in or verify page.
 * A query is kept only on the post page, for exactly one of its own keys
 * (`after`, `notification`, `comment`) with an id; any other query is dropped.
 * The path grants nothing: the page it leads to checks access as usual.
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > returnPathMaxLength) return null;
  if (hasUnsafeCharacter(value) || /[\\@#]/.test(value)) return null;
  if (value.includes("//")) return null;
  if (/%(?:2f|5c|2e)/i.test(value)) return null;
  const queryStart = value.indexOf("?");
  const path = queryStart === -1 ? value : value.slice(0, queryStart), query = queryStart === -1 ? "" : value.slice(queryStart);
  const segments = path.split("/");
  if (segments[0] !== "" || !isLocale(segments[1])) return null;
  if (segments.some((segment) => segment === "." || segment === "..")) return null;
  let url: URL;
  try { url = new URL(value, placeholderOrigin); } catch { return null; }
  if (url.origin !== placeholderOrigin || url.pathname !== path || url.hash) return null;
  if (identitySegments.has(segments[2])) return null;
  if (!query) return path;
  return postPage.test(path) && postPageQuery.test(query) ? path + query : path;
}

/** Where a signed-out visitor is sent: sign-in, carrying the page they asked for. */
export function signInPath(locale: Locale, returnTo: string): string {
  const safe = safeReturnPath(returnTo);
  return safe ? `/${locale}/signin?next=${encodeURIComponent(safe)}` : `/${locale}/signin`;
}

/** Cookie attributes for the return path (owner rule: HttpOnly, Secure, SameSite=Lax). */
export function returnPathCookieOptions(maxAge = returnPathCookieSeconds) {
  return { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge };
}
