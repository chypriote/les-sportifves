// The Drive load (docs/spec.md, part 3): CSV texts and the database state in, SQL statements out.
// It stops (DriveLoadStop) before it gives any statement when a row has no clear reading.
import { ADHERENT_FILES, loadAdherents } from "./adherents.ts";
import type { DriveState, Load } from "./load.ts";

export { DriveLoadStop, STATE_SQL, type DriveState } from "./load.ts";

// The CSV files that the folder must hold.
export const FILES: string[] = Object.values(ADHERENT_FILES);

export function driveLoad(files: Record<string, string>, state: DriveState): string[] {
  const load: Load = { files, state, statements: [] };
  loadAdherents(load);
  return load.statements;
}
