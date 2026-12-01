// What every part of the Drive load shares: the files, the database state, the statements, the stop.
import type { Format } from "../../app/db/schema.ts";
import { sqlText } from "../../app/db/seed.ts";
import type { PlayerLevel, Regularity } from "../../app/memberships.ts";
import { parseCsv } from "./csv.ts";

export const SEASON_ID = "2026-27";

export const PERSON_FIELDS = ["phone", "gender", "birth_date", "nationality", "address", "postal_code", "city"] as const;
export type PersonField = (typeof PERSON_FIELDS)[number];

// The rows that the load reads from the database before it plans anything.
export type DriveState = {
  seasons: { id: string }[];
  // The person fields that the Adherents file fills when they are empty (null here).
  people: ({ id: string; email: string | null } & Partial<Record<PersonField, string | null>>)[];
  // A Membership that this load makes has no Player Level and no Régularité here.
  memberships: { personId: string; playerLevel?: PlayerLevel | null; regularity?: Regularity | null }[];
  payments: { personId: string | null; priceName: string | null; amountCents: number }[];
  // The ticks are 0 or 1.
  prices: { name: string; fiveASide: number; sevenASide: number }[];
  teams: { id: string; name: string; format: Format }[];
  teamPlayers: { teamId: string; personId: string }[];
  fields: { id: string; name: string; position: number }[];
  slots: { fieldId: string; startTime: string }[];
  plans: { publishedAt: string | null }[];
  fixtures: { date: string; fieldId: string; startTime: string; teamAId: string; teamBId: string }[];
  tournaments: { id: string; month: string }[];
  participations: { tournamentId: string; personId: string }[];
};

export const STATE_SQL: Record<keyof DriveState, string> = {
  seasons: "SELECT id FROM seasons",
  people: `SELECT id, lower(email) AS email, ${PERSON_FIELDS.join(", ")} FROM people`,
  memberships: `SELECT person_id AS personId, player_level AS playerLevel, regularity FROM memberships WHERE season_id = '${SEASON_ID}'`,
  payments: `SELECT person_id AS personId, price_name AS priceName, amount_cents AS amountCents FROM payments WHERE season_id = '${SEASON_ID}'`,
  prices: `SELECT name, five_a_side AS fiveASide, seven_a_side AS sevenASide FROM season_prices WHERE season_id = '${SEASON_ID}'`,
  teams: `SELECT id, name, format FROM teams WHERE season_id = '${SEASON_ID}' AND archived = 0`,
  teamPlayers: `SELECT team_id AS teamId, person_id AS personId FROM team_players WHERE team_id IN (SELECT id FROM teams WHERE season_id = '${SEASON_ID}')`,
  fields: "SELECT id, name, position FROM fields",
  slots: `SELECT field_id AS fieldId, start_time AS startTime FROM championnat_slots WHERE season_id = '${SEASON_ID}'`,
  plans: `SELECT published_at AS publishedAt FROM championnat_plans WHERE season_id = '${SEASON_ID}'`,
  fixtures: `SELECT date, field_id AS fieldId, start_time AS startTime, team_a_id AS teamAId, team_b_id AS teamBId FROM championnat_fixtures WHERE season_id = '${SEASON_ID}'`,
  tournaments: `SELECT id, month FROM sunday_tournaments WHERE season_id = '${SEASON_ID}'`,
  participations: `SELECT tournament_id AS tournamentId, person_id AS personId FROM tournament_participations WHERE tournament_id IN (SELECT id FROM sunday_tournaments WHERE season_id = '${SEASON_ID}')`,
};

// Each part reads its files, adds to the state what it makes (so that the next part finds it) and adds its statements.
// Nothing is written before every part has finished.
export type Load = { files: Record<string, string>; state: DriveState; statements: string[] };

// The load stops: the message names the file and the line to correct.
export class DriveLoadStop extends Error {
  constructor(reason: string, file?: string, line?: number) {
    super([file, line && `line ${line}`, reason].filter(Boolean).join(", "));
  }
}

export type Row = { file: string; line: number; get: (header: string) => string };

// The data rows of a file with its headers in line 1. Empty rows are left out, and so is a row with one number only (a total).
export function table(load: Load, file: string, headers: string[]): Row[] {
  const text = load.files[file];
  if (text === undefined) throw new DriveLoadStop("the file is missing", file);
  const [head, ...rows] = parseCsv(text);
  const at = new Map(headers.map((h) => [h, head?.cells.indexOf(h) ?? -1]));
  for (const [header, index] of at) if (index < 0) throw new DriveLoadStop(`no column "${header}"`, file, 1);
  return rows
    .filter(({ cells }) => {
      const filled = cells.filter(Boolean);
      return filled.length > 1 || (filled.length === 1 && !/^[\d.,]+$/.test(filled[0]!));
    })
    .map(({ line, cells }) => ({ file, line, get: (header) => cells[at.get(header)!] ?? "" }));
}

type Value = string | number | boolean | null;

const sqlValue = (value: Value) => (value === null ? "NULL" : typeof value === "string" ? sqlText(value) : String(Number(value)));

export function insert(table: string, values: Record<string, Value>): string {
  return `INSERT INTO ${table} (${Object.keys(values).join(", ")}) VALUES (${Object.values(values).map(sqlValue).join(", ")});`;
}

// Replaces the columns of the rows that have the values of "where".
export function update(table: string, values: Record<string, Value>, where: Record<string, Value>): string {
  const pairs = (of: Record<string, Value>) => Object.entries(of).map(([column, value]) => `${column} = ${sqlValue(value)}`);
  return `UPDATE ${table} SET ${pairs(values).join(", ")} WHERE ${pairs(where).join(" AND ")};`;
}

// Fills the columns that are empty; a column with a value keeps it.
export function fillEmpty(table: string, id: string, values: Record<string, Value>): string | null {
  const filled = Object.entries(values).filter(([, value]) => value !== null);
  if (!filled.length) return null;
  return `UPDATE ${table} SET ${filled.map(([column, value]) => `${column} = COALESCE(${column}, ${sqlValue(value)})`).join(", ")} WHERE id = ${sqlValue(id)};`;
}
