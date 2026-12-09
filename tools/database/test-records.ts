// The single place that adds test-database records to the local manifest.
// Every command that creates a disposable test database registers its record
// here first (local.mts → registerRunRecords()), and a source test in
// test-records.test.ts fails if any other code adds a record. The container is
// checked before anything is written: a run started on a stopped container
// used to write its record, fail at its first SQL statement, and fail again in
// its own cleanup, leaving the record behind (seen 2026-12-08).
import { containerRunRefusal, type ContainerState } from "./owned-resources.ts";
import type { DatabaseRecord, LocalManifest } from "./targets.ts";

export type RecordWriter = {
  /** A fresh `docker inspect` of the project's container, read before anything is written. */
  containerState(): ContainerState;
  /** Validates and writes the manifest (local.mts → save()). */
  save(m: LocalManifest): void;
};

export function registerTestRecords(m: LocalManifest, records: DatabaseRecord[], writer: RecordWriter) {
  const refusal = containerRunRefusal(writer.containerState());
  if (refusal) throw new Error(`Refused: the project database container ${m.container} ${refusal}. Nothing was written.`);
  const registered = new Set(m.databases.map(d => d.name));
  for (const record of records) {
    if (record.kind !== "test") throw new Error(`Refusing to register ${record.name}: only test records are registered here. Nothing was written.`);
    // A name already in the manifest belongs to another run or a leftover; never adopt it.
    if (registered.has(record.name)) throw new Error(`Refusing to register ${record.name}: that name is already in the manifest. Nothing was written.`);
    registered.add(record.name);
  }
  m.databases.push(...records);
  writer.save(m);
}
