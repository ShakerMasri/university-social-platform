// The time zone every post and comment time is shown in, on the server and in
// the browser alike (owner decision 2026-11-30). One setting for the whole
// app, so a page rendered on the server and hydrated in a browser in another
// zone shows the same text and never mismatches. Next.js inlines the
// NEXT_PUBLIC_ value into both bundles at build time. While this is the
// campus time zone, times carry no zone label; <time dateTime> keeps the
// exact instant for assistive technology and tools.
export const defaultDisplayTimeZone = "Asia/Hebron";

/** Returns the configured IANA time zone, or the default; rejects anything Intl does not know. */
export function checkedDisplayTimeZone(value: string | undefined): string {
  const zone = value?.trim() || defaultDisplayTimeZone;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    throw new Error("NEXT_PUBLIC_DISPLAY_TIME_ZONE must be an IANA time zone name, such as Asia/Hebron");
  }
  return zone;
}

export const displayTimeZone = checkedDisplayTimeZone(process.env.NEXT_PUBLIC_DISPLAY_TIME_ZONE);

/** A post or comment time, such as "Nov 20, 2026, 12:00 PM", in the display time zone. */
export function formatDateTime(date: Date, locale: string, timeZone = displayTimeZone): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(date);
}

/**
 * A date with its year and no time, such as "Nov 20, 2026", in the display
 * time zone. Used where the year matters more than the hour, such as search
 * results that span academic years.
 */
export function formatDate(date: Date, locale: string, timeZone = displayTimeZone): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone }).format(date);
}
