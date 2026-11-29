import type { Locale } from "./locales";

/**
 * Community names in alphabetical order for the reader's language: Arabic
 * and Latin letters, case and accents folded, digits by value ("Course 2"
 * before "Course 10"), id as the tie-break so equal names keep one order.
 * The one comparator for the navigation, the Communities page and the
 * composer's picker.
 */
export function sortByName<T extends { id: string; name: string }>(items: readonly T[], locale: Locale): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true });
  return [...items].sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
