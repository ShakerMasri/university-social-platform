import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.ts";
import { sessionTimeZone, withSessionOptions } from "./session-options.ts";

/**
 * The app's database client. The local launcher (`tools/identity/server.mts`)
 * and the database tests both build it here, so the tests exercise the same
 * connection settings the app runs with. Callers check the target first.
 */
export function createRuntimeDatabase(connectionString: string) {
  const adapter = new PrismaPg(withSessionOptions({ connectionString, connectionTimeoutMillis: 5000, max: 4 }));
  return new PrismaClient({ adapter, log: [] });
}

/** Fixed texts: neither may ever carry a driver message, connection URL, role or password. */
export const sessionCheckFailed = "Database session check failed; no connection details printed";
export const sessionNotUtc = "Database sessions must run in UTC; refusing to start";

/**
 * Refuses a client whose sessions do not run in UTC. The launcher checks this
 * once before serving. A driver error is never passed on (not as the message,
 * not as `cause`): like `assertDatabaseIdentity()`, it is replaced by a fixed
 * text, because driver errors can name the server, role or connection URL.
 */
export async function assertSessionTimeZone(database: PrismaClient) {
  let zone: unknown;
  try {
    const [row] = await database.$queryRaw<{ zone: string }[]>`SELECT current_setting('TimeZone') AS zone`;
    zone = row?.zone;
  } catch {
    throw new Error(sessionCheckFailed);
  }
  if (zone !== sessionTimeZone) throw new Error(sessionNotUtc);
}
