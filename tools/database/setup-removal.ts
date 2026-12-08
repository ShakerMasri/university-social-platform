// npm run db:cleanup (and the Windows Feed QA cleanup): deletes this whole local
// setup on purpose: its container, volume, development data and credentials.
// This module fixes the order: every refusal runs before the first destructive
// step. local.mts supplies the steps; the tests supply fakes.
import type { DatabaseRecord } from "./targets.ts";

/** The only files the project-local directory may hold when the setup is removed. */
export const operationalFiles = ["bootstrap-password", "compose.env", "manifest.json"] as const;
const removableFiles: readonly string[] = [...operationalFiles, "run.lock"];

export type SetupRemovalSteps = {
  /** Takes the run lock: throws while another run holds it, replaces a stale one. Returns its release. */
  takeRunLock: () => () => void;
  /** Registration files present: preview, preview check, browser test server, manual QA. */
  registrationsPresent: () => readonly string[];
  /** The project-local directory and where it must be. */
  localDirectory: { path: string; expected: string; files: () => readonly string[] };
  /** The exact owned container, volume and local Docker context; throws on any mismatch. */
  verifyOwnedResources: () => void;
  records: readonly DatabaseRecord[];
  /** The database's ownership marker and roles; throws on a mismatch. */
  checkIdentity: (record: DatabaseRecord) => Promise<void>;
  /** Stops and removes the container and volume, then the operational files, the lock and the directory. */
  destroy: () => void;
};

// What each registration file belongs to and the command that stops it, or
// clears it when its session is already gone.
const registrationHints: Readonly<Record<string, string>> = {
  ".cache/m2-preview.json": "dev or preview server; stop it with npm run preview:stop, which also clears this file when the server is already gone",
  ".cache/m2-preview-check.json": "preview check or manual QA server; for manual QA run npm run qa:manual:stop; a file left by a killed preview check needs a person to look",
  ".cache/m2-browser.json": "browser test server; if no browser test run is active, npm run db:clean-tests checks it and npm run db:clean-tests:remove clears it",
  ".cache/manual-qa.json": "manual QA session; stop it with npm run qa:manual:stop, which also cleans up after a session that is no longer running",
};

/** db:cleanup's refusal while registration files exist, with the way out for each. */
export function registrationRefusal(registered: readonly string[]) {
  const listed = registered.map(file => `${file}: ${registrationHints[file] ?? "inspect it"}`);
  return `Stop the owned local preview, test server or manual QA session before database cleanup (${listed.join("; ")})`;
}

export async function removeLocalSetup(steps: SetupRemovalSteps) {
  const release = steps.takeRunLock();
  try {
    const registered = steps.registrationsPresent();
    if (registered.length) throw new Error(registrationRefusal(registered));
    if (steps.localDirectory.path !== steps.localDirectory.expected) throw new Error("Local cleanup path mismatch");
    steps.verifyOwnedResources();
    for (const record of steps.records) {
      if (!record.ready) throw new Error("Incomplete database setup requires inspection; automatic cleanup refused");
      await steps.checkIdentity(record);
    }
    // The directory is removed last; an unknown file would make that fail after the container is gone.
    const unexpected = steps.localDirectory.files().filter(file => !removableFiles.includes(file));
    if (unexpected.length) throw new Error(`Unexpected files in ${steps.localDirectory.path} (${unexpected.join(", ")}); inspect them before database cleanup`);
    steps.destroy();
  } finally { release(); }
}
