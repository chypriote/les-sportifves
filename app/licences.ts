// The FSGT export: comma separator, every value quoted, UTF-8, dates as dd/mm/yyyy, French headers.

import { orNull } from "./form";

export type LicenceInput = {
  number: string;
  firstName: string;
  surname: string;
  sex: string | null;
  birthDate: string | null;
  state: string;
  issuedOn: string | null;
  validFrom: string;
  validUntil: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  postalCode: string | null;
  city: string | null;
};

export type RowError = { line: number; error: "licenceNumber" | "licenceNames" | "licenceState" | "licenceDate" };

const HEADERS = {
  number: "Code Adhérent",
  surname: "Nom",
  firstName: "Prénom",
  sex: "Sexe",
  birthDate: "Date de naissance",
  state: "État",
  issuedOn: "Prise le",
  validFrom: "Valide depuis le",
  validUntil: "Valide jusqu'au",
  email: "Email",
  phone: "Téléphone",
  address: "Adresse",
  postalCode: "Code postal",
  city: "Ville",
} as const;

const REQUIRED = ["number", "surname", "firstName", "state", "validFrom", "validUntil"] as const;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  let started = false;
  const endRow = () => {
    row.push(value);
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
    value = "";
    started = false;
  };
  const input = text.replace(/^﻿/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') {
        value += '"';
        i++;
      } else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"' && !started) {
      quoted = true;
      started = true;
    } else if (c === ",") {
      row.push(value);
      value = "";
      started = false;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      endRow();
    } else {
      value += c;
      started = true;
    }
  }
  if (value !== "" || row.length) endRow();
  return rows;
}

// dd/mm/yyyy to yyyy-mm-dd; null when it is not a real date.
export function frDate(value: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseLicenceCsv(
  text: string,
): { error: "licenceFile" } | { rows: LicenceInput[]; errors: RowError[] } {
  const [header, ...lines] = parseCsv(text);
  if (!header) return { error: "licenceFile" };
  const index = new Map(header.map((h, i) => [h.trim().normalize("NFC"), i]));
  if (REQUIRED.some((k) => !index.has(HEADERS[k].normalize("NFC")))) return { error: "licenceFile" };
  const rows: LicenceInput[] = [];
  const errors: RowError[] = [];
  lines.forEach((cells, n) => {
    const line = n + 2;
    const get = (k: keyof typeof HEADERS) => {
      const i = index.get(HEADERS[k].normalize("NFC"));
      return (i === undefined ? "" : (cells[i] ?? "")).trim();
    };
    const number = get("number");
    const dates = {
      validFrom: frDate(get("validFrom")),
      validUntil: frDate(get("validUntil")),
      birthDate: get("birthDate") ? frDate(get("birthDate")) : null,
      issuedOn: get("issuedOn") ? frDate(get("issuedOn")) : null,
    };
    const problem: RowError["error"] | null = !number
      ? "licenceNumber"
      : !get("firstName") || !get("surname")
        ? "licenceNames"
        : !get("state")
          ? "licenceState"
          : !dates.validFrom || !dates.validUntil || (get("birthDate") && !dates.birthDate) || (get("issuedOn") && !dates.issuedOn)
            ? "licenceDate"
            : null;
    if (problem) return void errors.push({ line, error: problem });
    rows.push({
      number,
      firstName: get("firstName"),
      surname: get("surname"),
      sex: orNull(get("sex")),
      birthDate: dates.birthDate,
      state: get("state"),
      issuedOn: dates.issuedOn,
      validFrom: dates.validFrom!,
      validUntil: dates.validUntil!,
      email: orNull(get("email")),
      phone: orNull(get("phone")),
      address: orNull(get("address")),
      postalCode: orNull(get("postalCode")),
      city: orNull(get("city")),
    });
  });
  return { rows, errors };
}

// Case, accents and spacing do not count when names are compared.
export const nameKey = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/\s+/g, " ").trim();

export function isValidLicence(l: { state: string; validFrom: string; validUntil: string }, today: string) {
  return l.state.trim().toLowerCase() === "active" && l.validFrom <= today && today <= l.validUntil;
}

export type Difference = "firstName" | "surname" | "birthDate";

// What on the Licence is not the same as on the person record.
export function differences(
  l: { firstName: string; surname: string; birthDate: string | null },
  p: { firstName: string; surname: string; birthDate: string | null },
): Difference[] {
  const found: Difference[] = [];
  if (nameKey(l.firstName) !== nameKey(p.firstName)) found.push("firstName");
  if (nameKey(l.surname) !== nameKey(p.surname)) found.push("surname");
  if ((l.birthDate ?? "") !== (p.birthDate ?? "")) found.push("birthDate");
  return found;
}

export const namesDiffer = (
  l: { firstName: string; surname: string; birthDate: string | null },
  p: { firstName: string; surname: string; birthDate: string | null },
) => differences(l, p).length > 0;
