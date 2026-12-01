// What every part of the Drive load shares: the files, the database state, the statements, the stop.
import { parseCsv } from "./csv.ts";

export const SEASON_ID = "2026-27";

// The rows that the load reads from the database before it plans anything.
export type DriveState = {
  seasons: { id: string }[];
  people: { id: string; email: string | null }[];
  memberships: { personId: string }[];
  payments: { personId: string | null; priceName: string | null; amountCents: number; paidAt: string }[];
};

export const STATE_SQL: Record<keyof DriveState, string> = {
  seasons: "SELECT id FROM seasons",
  people: "SELECT id, lower(email) AS email FROM people",
  memberships: `SELECT person_id AS personId FROM memberships WHERE season_id = '${SEASON_ID}'`,
  payments: `SELECT person_id AS personId, price_name AS priceName, amount_cents AS amountCents, paid_at AS paidAt FROM payments WHERE season_id = '${SEASON_ID}'`,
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

const sqlValue = (value: Value) =>
  value === null ? "NULL" : typeof value === "string" ? `'${value.replaceAll("'", "''")}'` : String(Number(value));

export function insert(table: string, values: Record<string, Value>, orIgnore = false): string {
  return `INSERT${orIgnore ? " OR IGNORE" : ""} INTO ${table} (${Object.keys(values).join(", ")}) VALUES (${Object.values(values).map(sqlValue).join(", ")});`;
}

// Fills the columns that are empty; a column with a value keeps it.
export function fillEmpty(table: string, id: string, values: Record<string, Value>): string | null {
  const filled = Object.entries(values).filter(([, value]) => value !== null);
  if (!filled.length) return null;
  return `UPDATE ${table} SET ${filled.map(([column, value]) => `${column} = COALESCE(${column}, ${sqlValue(value)})`).join(", ")} WHERE id = ${sqlValue(id)};`;
}
