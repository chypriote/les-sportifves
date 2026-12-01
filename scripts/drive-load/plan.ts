// The Drive load (docs/spec.md, part 3): CSV texts and the database state in, SQL statements out.
// It stops (DriveLoadStop) before it gives any statement when a row has no clear reading.
import { ADHERENT_FILES, loadAdherents } from "./adherents.ts";
import { CALENDRIER_FILE, loadCalendrier } from "./calendrier.ts";
import { EQUIPES_FILES, loadEquipes } from "./equipes.ts";
import type { DriveState, Load } from "./load.ts";
import { loadTournois, TOURNOIS_FILE } from "./tournois.ts";

export { DriveLoadStop, STATE_SQL, type DriveState } from "./load.ts";

// The CSV files that the folder holds. The files of "Adhérents" are needed; each other file is loaded when it is there.
export const FILES: string[] = [...Object.values(ADHERENT_FILES), ...Object.values(EQUIPES_FILES), CALENDRIER_FILE, TOURNOIS_FILE];

// The order counts: the Teams need the Memberships, the calendar needs the Teams, a Tournament Guest is a person that no other file made.
export function driveLoad(files: Record<string, string>, state: DriveState): string[] {
  const load: Load = { files, state, statements: [] };
  loadAdherents(load);
  loadEquipes(load);
  loadCalendrier(load);
  loadTournois(load);
  return load.statements;
}
