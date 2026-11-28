import { Prisma } from "../../generated/prisma/client.ts";

// Fixed SQL fragments shared by the archive and community search. Every term
// is bound. Prisma's ordinary filters cannot normalize Arabic marks/NFC at
// read time; this matches normalizeArchiveText in ./normalize.ts.
export function normalizedSql(text: Prisma.Sql) {
  return Prisma.sql`lower(regexp_replace(normalize(${text}, NFC), ${"[\u0640\u064b-\u0652\u0670]"}, '', 'g'))`;
}
/** True when the normalized text contains every term. */
export function matchesSql(text: Prisma.Sql, terms: readonly string[]) {
  return Prisma.join(terms.map(term => Prisma.sql`strpos(${normalizedSql(text)}, ${term}) > 0`), " AND ");
}
