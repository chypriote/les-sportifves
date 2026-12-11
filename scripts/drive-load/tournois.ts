// The Suivi tournois file, tab "Suivi Inscriptions": the headers in row 2, one row per person, one column per month with an X for a participation.
import { EMAIL } from "../../app/sections.ts";
import { parseCsv } from "./csv.ts";
import { DriveLoadStop, insert, type Load } from "./load.ts";

export const TOURNOIS_FILE = "tournois.csv";

// Columns A, B and C, and the count column R: the months of the Season follow it. The month headers are dates whose text depends on the export.
const [SURNAME, FIRST_NAME, EMAIL_AT, COUNT] = [0, 1, 2, 17];
const COUNT_HEADER = /^nb particip 2026\/2027/i;
// Columns S, T and U. The later months are not loaded.
const MONTHS = ["2026-09", "2026-10", "2026-11"];

export function loadTournois(load: Load) {
  const file = TOURNOIS_FILE;
  const text = load.files[file];
  if (text === undefined) return;
  const rows = parseCsv(text);
  const head = rows.findIndex(({ cells }) => cells[SURNAME]?.toLowerCase() === "nom" && cells[EMAIL_AT]?.toLowerCase() === "email");
  if (head < 0) throw new DriveLoadStop('no row with the headers "Nom" and "Email"', file);
  if (!COUNT_HEADER.test(rows[head]!.cells[COUNT] ?? "")) throw new DriveLoadStop('column R is not "Nb particip 2026/2027"', file, rows[head]!.line);

  // The line of the loaded row of each email.
  const loaded = new Map<string, number>();
  for (const { line, cells } of rows.slice(head + 1)) {
    const stop = (reason: string) => new DriveLoadStop(reason, file, line);
    const months = MONTHS.filter((month, i) => {
      const mark = cells[COUNT + 1 + i] ?? "";
      if (mark && mark.toLowerCase() !== "x") throw stop(`the mark "${mark}" of ${month} is not an X`);
      return mark;
    });
    if (!months.length) continue;
    const email = (cells[EMAIL_AT] ?? "").toLowerCase();
    if (!EMAIL.test(email)) throw stop("no email in column C");
    if (loaded.has(email)) throw stop(`this email also has an X in line ${loaded.get(email)}`);
    loaded.set(email, line);
    let personId = load.state.people.find((p) => p.email === email)?.id;
    if (!personId) {
      // A Tournament Guest: a person with no Membership.
      const [surname, firstName] = [cells[SURNAME], cells[FIRST_NAME]];
      if (!surname || !firstName) throw stop("no first name or no surname");
      personId = crypto.randomUUID();
      load.statements.push(insert("people", { id: personId, first_name: firstName, surname, email }));
      load.state.people.push({ id: personId, email });
    }
    for (const month of months) {
      const tournament = load.state.tournaments.find((t) => t.month === month);
      if (!tournament) throw stop(`Season has no Sunday Tournament for ${month}`);
      if (load.state.participations.some((p) => p.tournamentId === tournament.id && p.personId === personId)) continue;
      load.statements.push(insert("tournament_participations", { id: crypto.randomUUID(), tournament_id: tournament.id, person_id: personId }));
      load.state.participations.push({ tournamentId: tournament.id, personId });
    }
  }
}
