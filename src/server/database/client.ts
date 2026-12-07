import "server-only";
import { assertDatabaseIdentity, readManifest } from "../../../tools/database/targets.ts";
import { createRuntimeDatabase } from "./runtime-client.ts";

// Local M1b only. A later deployment needs its own explicit operational configuration.
// Callers choose a target; there is no ambient DATABASE_URL/default PostgreSQL fallback.
// The client is the app's own (`createRuntimeDatabase()`): sessions pinned to UTC.
export async function createLocalDatabase(connectionString: string) {
  const manifest = readManifest();
  await assertDatabaseIdentity(connectionString, manifest, "runtime");
  return createRuntimeDatabase(connectionString);
}
