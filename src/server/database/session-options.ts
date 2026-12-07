/**
 * Startup options for every PostgreSQL connection this project opens: the
 * app, the local tools and the tests (owner decision A4, Stage 8). Sessions
 * run in UTC: the Prisma adapter writes Dates as zone-less text and reads them
 * back as UTC, so any other session zone (a server, database or role default,
 * or PGOPTIONS) would shift stored and read times.
 *
 * The pg driver and the Prisma adapter send a connection's `options` instead
 * of PGOPTIONS, never both. So an operator's PGOPTIONS (for example a
 * statement_timeout) is kept here, with the pin appended last: when a startup
 * option sets the same parameter twice, PostgreSQL applies the later one.
 *
 * Not covered: the Prisma CLI (`migrate deploy`, `migrate diff`), whose
 * schema engine takes no pg options, and whose guarded URL may not carry a
 * query string (`validateTarget()`). The migrations contain no
 * zone-dependent SQL: every timestamp column is TIMESTAMPTZ.
 */
export const sessionTimeZone = "UTC";
const timeZonePin = `-c TimeZone=${sessionTimeZone}`;

/** The options string: the inherited PGOPTIONS, if any, then the UTC pin. */
export function sessionOptions(inherited: string | undefined = process.env.PGOPTIONS) {
  const kept = inherited?.trim();
  return kept ? `${kept} ${timeZonePin}` : timeZonePin;
}

/** A pg client or pool config with the session options added. */
export function withSessionOptions<T extends object>(config: T): T & { options: string } {
  return { ...config, options: sessionOptions() };
}
