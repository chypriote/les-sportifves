// The Calendrier file, tab "FOOT 5 2026 - 2027": the access notes in column B above the row "Dates", one header per Field
// in that row (4 columns each, from column C), then one row per Wednesday with a Fixture per Field: home, "vs", away, time.
import { isWednesday } from "../../app/championnat.ts";
import { parseCsv } from "./csv.ts";
import { sameName } from "./equipes.ts";
import { DriveLoadStop, insert, SEASON_ID, update, type Load } from "./load.ts";

export const CALENDRIER_FILE = "calendrier-foot-5.csv";

// Only these Wednesdays are loaded. The rows after them are copies of older calendars, shown with no year.
const YEAR = 2026;
const FIRST = "2026-09-23";
const LAST = "2026-12-16";

const MONTHS = ["janv", "fevr", "mars", "avr", "mai", "juin", "juil", "aout", "sept", "oct", "nov", "dec"];

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// "23-sept.", "07-oct." (the year is not shown) or "23/09/2026".
function dateOf(text: string): string | null {
  const short = /^(\d{1,2})[-\s]([a-z]+)\.?$/.exec(plain(text));
  const long = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const [year, month, day] = short ? [YEAR, MONTHS.indexOf(short[2]!) + 1, Number(short[1])] : long ? [Number(long[3]), Number(long[2]), Number(long[1])] : [0, 0, 0];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (!month || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

// "20:00", "20:00:00", "20h15", "20H45" or "20h".
function timeOf(text: string): string | null {
  const m = /^(\d{1,2})\s*(?:[hH]\s*(\d{2})?|:(\d{2})(?::\d{2})?)$/.exec(text);
  const [hour, minute] = [Number(m?.[1]), Number(m?.[2] ?? m?.[3] ?? 0)];
  return m && hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null;
}

// One Field of the header row. "EPMT - 1" and "EPMT -2" are one Field, "EPMT".
type Header = { name: string; address: string; code: string };

function headerOf(cell: string): Header {
  const [first = "", ...rest] = cell.split("\n").map((line) => line.trim()).filter(Boolean);
  const [, address = "", code = ""] = /^(.*?)[.\s]*(Digicode\s*:.*)?$/i.exec(rest.join(" ")) ?? [];
  return { name: first.replace(/\s*-\s*\d+$/, ""), address, code };
}

// One spelling for "URBAN SOCCER - QUAI D'IVRY" and "Urban Soccer Quai d'Ivry".
const fieldKey = (name: string) => plain(name).replace(/[^a-z0-9]/g, "");

type Fixture = { date: string; header: Header; startTime: string; teamAId: string; teamBId: string };

export function loadCalendrier(load: Load) {
  const file = CALENDRIER_FILE;
  const text = load.files[file];
  if (text === undefined) return;
  const rows = parseCsv(text);
  const head = rows.findIndex((row) => row.cells[0]?.toLowerCase() === "dates");
  if (head < 0) throw new DriveLoadStop('no row "Dates"', file);
  const notes = rows.slice(0, head).map((row) => row.cells[1] ?? "").filter(Boolean).join("\n");
  const headers = new Map<number, Header>();
  rows[head]!.cells.forEach((cell, column) => {
    if (cell && column >= 2 && column % 4 === 2) headers.set(column, headerOf(cell));
  });

  const fixtures: Fixture[] = [];
  for (const { line, cells } of rows.slice(head + 1)) {
    const stop = (reason: string) => new DriveLoadStop(reason, file, line);
    const shown = cells[0] ?? "";
    // The year alone is no Wednesday.
    if (!shown || /^\d{4}$/.test(shown)) continue;
    const date = dateOf(shown);
    if (!date) throw stop(`"${shown}" is not a date`);
    if (date < FIRST || date > LAST) break;
    if (!isWednesday(date)) throw stop(`${date} is not a Wednesday`);
    const playing = new Set<string>();
    for (let column = 2; column < cells.length; column += 4) {
      const [home = "", , away = "", time = ""] = cells.slice(column, column + 4);
      if (!home && !away) continue;
      if (!home || !away) throw stop(`the Fixture of "${home || away}" has one Team only`);
      const header = headers.get(column);
      if (!header) throw stop(`the Fixture of "${home}" is under no Field`);
      const startTime = timeOf(time);
      if (!startTime) throw stop(`"${time}" is not a time`);
      const [teamAId, teamBId] = [home, away].map((name) => {
        const team = load.state.teams.find((t) => t.format === "five" && sameName(t.name, name));
        if (!team) throw stop(`no 5-a-side Team has the name "${name}"`);
        if (playing.has(team.id)) throw stop(`"${name}" has two Fixtures`);
        playing.add(team.id);
        return team.id;
      }) as [string, string];
      fixtures.push({ date, header, startTime, teamAId, teamBId });
    }
    if (date === LAST) break;
  }
  if (!fixtures.length) throw new DriveLoadStop(`no Wednesday from ${FIRST} to ${LAST} with a Fixture`, file);

  const knownField = (header: Header) => load.state.fields.find((f) => fieldKey(f.name) === fieldKey(header.name));
  // Fixtures of the Season that are not in the file are another calendar: the load does not publish it.
  const others = load.state.fixtures.filter(
    (known) =>
      !fixtures.some(
        (f) => f.date === known.date && f.startTime === known.startTime && f.teamAId === known.teamAId && f.teamBId === known.teamBId && knownField(f.header)?.id === known.fieldId,
      ),
  );
  if (others.length) throw new DriveLoadStop(`Season ${SEASON_ID} has ${others.length} Fixture(s) of the Championnat Interne that are not in the file`, file);

  // The Field of a header: the one in the app with this name, else a new one. Gives the id.
  const fieldId = (header: Header): string => {
    const known = knownField(header);
    if (known) return known.id;
    if (!header.address) throw new DriveLoadStop(`the new Field "${header.name}" has no address`, file, rows[head]!.line);
    const id = crypto.randomUUID();
    const position = Math.max(0, ...load.state.fields.map((f) => f.position)) + 1;
    // The access notes hold the codes of the Field that has a Digicode: no other Field gets them.
    const description = header.code ? [notes, header.code].filter(Boolean).join("\n\n") : null;
    load.statements.push(insert("fields", { id, name: header.name, address: header.address, is_used: true, five_a_side: true, description_fr: description, position }));
    load.state.fields.push({ id, name: header.name, position });
    return id;
  };

  const dates = fixtures.map((f) => f.date).sort();
  const [plan] = load.state.plans;
  if (!plan) {
    const publishedAt = new Date().toISOString();
    load.statements.push(insert("championnat_plans", { season_id: SEASON_ID, first_date: dates[0]!, last_date: dates.at(-1)!, published_at: publishedAt }));
    load.state.plans.push({ publishedAt });
  } else if (!plan.publishedAt) {
    plan.publishedAt = new Date().toISOString();
    load.statements.push(update("championnat_plans", { published_at: plan.publishedAt }, { season_id: SEASON_ID }));
  }
  for (const { header, ...planned } of fixtures) {
    const fixture = { ...planned, fieldId: fieldId(header) };
    if (!load.state.slots.some((s) => s.fieldId === fixture.fieldId && s.startTime === fixture.startTime)) {
      load.statements.push(insert("championnat_slots", { id: crypto.randomUUID(), season_id: SEASON_ID, field_id: fixture.fieldId, start_time: fixture.startTime }));
      load.state.slots.push(fixture);
    }
    const same = (f: typeof fixture) => (["date", "fieldId", "startTime", "teamAId", "teamBId"] as const).every((key) => f[key] === fixture[key]);
    if (load.state.fixtures.some(same)) continue;
    load.statements.push(
      insert("championnat_fixtures", {
        id: crypto.randomUUID(),
        season_id: SEASON_ID,
        date: fixture.date,
        field_id: fixture.fieldId,
        start_time: fixture.startTime,
        team_a_id: fixture.teamAId,
        team_b_id: fixture.teamBId,
      }),
    );
    load.state.fixtures.push(fixture);
  }
}
