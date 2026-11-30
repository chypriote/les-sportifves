import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { currentAdherents } from "./adherents.server";
import { licences, people, seasons, teamPlayers, teams } from "./db/schema";
import { orNull } from "./form";
import { teamNamesByPerson } from "./teams.server";
import { differences, isValidLicence, namesDiffer, nameKey, parseLicenceCsv, type LicenceInput, type RowError } from "./licences";

export type LicenceError = RowError["error"] | "licenceFile" | "licencePerson" | "licenceExists";
export type ImportResult = { imported: number; linked: number; waiting: number; errors: RowError[] };

const BATCH = 50;

// Match by an already known licence number, then by names + birth date when exactly one person fits.
function matchByNames(row: LicenceInput, everyone: (typeof people.$inferSelect)[]): string | null {
  if (!row.birthDate) return null;
  const found = everyone.filter(
    (p) =>
      p.birthDate === row.birthDate && nameKey(p.firstName) === nameKey(row.firstName) && nameKey(p.surname) === nameKey(row.surname),
  );
  return found.length === 1 ? found[0].id : null;
}

export async function importLicences(d1: D1Database, text: string): Promise<{ error: "licenceFile" } | ImportResult> {
  const parsed = parseLicenceCsv(text);
  if ("error" in parsed) return parsed;
  const db = drizzle(d1);
  const everyone = await db.select().from(people);
  const existing = new Map((await db.select().from(licences)).map((l) => [l.number, l]));
  let linked = 0;
  let waiting = 0;
  const writes = parsed.rows.map((row) => {
    const known = existing.get(row.number);
    const personId = known?.personId ?? matchByNames(row, everyone);
    const skipped = !personId && (known?.skipped ?? false);
    const next = { ...row, personId, skipped };
    existing.set(row.number, { ...next });
    return next;
  });
  // The last occurrence of a number wins, so count the final state only.
  const finals = new Map(writes.map((w) => [w.number, w]));
  for (const w of finals.values()) {
    if (w.personId) linked++;
    else waiting++;
  }
  const statements = writes.map((w) =>
    db
      .insert(licences)
      .values(w)
      .onConflictDoUpdate({ target: licences.number, set: { ...w, number: undefined } }),
  );
  for (let i = 0; i < statements.length; i += BATCH) {
    await db.batch(statements.slice(i, i + BATCH) as unknown as [(typeof statements)[number], ...(typeof statements)[number][]]);
  }
  return { imported: finals.size, linked, waiting, errors: parsed.errors };
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (v: string) => ISO.test(v) && !Number.isNaN(Date.parse(v));

export function parseLicenceForm(form: FormData): { value: LicenceInput & { personId: string }; error?: undefined } | { error: LicenceError; value?: undefined } {
  const number = field(form, "number");
  const firstName = field(form, "firstName");
  const surname = field(form, "surname");
  const state = field(form, "state");
  const birthDate = field(form, "birthDate");
  const issuedOn = field(form, "issuedOn");
  const validFrom = field(form, "validFrom");
  const validUntil = field(form, "validUntil");
  const personId = field(form, "personId");
  if (!number) return { error: "licenceNumber" };
  if (!firstName || !surname) return { error: "licenceNames" };
  if (!state) return { error: "licenceState" };
  if (!isIso(validFrom) || !isIso(validUntil) || (birthDate && !isIso(birthDate)) || (issuedOn && !isIso(issuedOn))) {
    return { error: "licenceDate" };
  }
  if (!personId) return { error: "licencePerson" };
  return {
    value: {
      number,
      personId,
      firstName,
      surname,
      sex: orNull(field(form, "sex")),
      birthDate: orNull(birthDate),
      state,
      issuedOn: orNull(issuedOn),
      validFrom,
      validUntil,
      email: orNull(field(form, "email")),
      phone: orNull(field(form, "phone")),
      address: orNull(field(form, "address")),
      postalCode: orNull(field(form, "postalCode")),
      city: orNull(field(form, "city")),
    },
  };
}

export async function saveLicence(
  d1: D1Database,
  input: LicenceInput & { personId: string },
  mode: "add" | "edit",
): Promise<{ error?: LicenceError }> {
  const db = drizzle(d1);
  const [person] = await db.select({ id: people.id }).from(people).where(eq(people.id, input.personId));
  if (!person) return { error: "licencePerson" };
  const [known] = await db.select({ number: licences.number }).from(licences).where(eq(licences.number, input.number));
  if (mode === "add" && known) return { error: "licenceExists" };
  if (mode === "edit" && !known) throw new Response("Not found", { status: 404 });
  await db
    .insert(licences)
    .values({ ...input, skipped: false })
    .onConflictDoUpdate({ target: licences.number, set: { ...input, number: undefined, skipped: false } });
  return {};
}

export async function linkLicence(d1: D1Database, number: string, personId: string): Promise<{ error?: LicenceError }> {
  const db = drizzle(d1);
  const [person] = await db.select({ id: people.id }).from(people).where(eq(people.id, personId));
  if (!person) return { error: "licencePerson" };
  await db.update(licences).set({ personId, skipped: false }).where(eq(licences.number, number));
  return {};
}

export async function skipLicence(d1: D1Database, number: string) {
  await drizzle(d1).update(licences).set({ skipped: true }).where(eq(licences.number, number));
}

export async function getLicence(d1: D1Database, number: string) {
  const [row] = await drizzle(d1).select().from(licences).where(eq(licences.number, number));
  return row ?? null;
}

export async function getLicencesPage(d1: D1Database, today: string) {
  const db = drizzle(d1);
  const everyone = await db.select().from(people).orderBy(asc(people.surname), asc(people.firstName));
  const byId = new Map(everyone.map((p) => [p.id, p]));
  const all = await db.select().from(licences).orderBy(asc(licences.surname), asc(licences.firstName));
  // A skipped row needs no link; a suggestion is the one person with the same names.
  const unlinked = all
    .filter((l) => !l.personId && !l.skipped)
    .map((l) => {
      const same = everyone.filter((p) => nameKey(p.firstName) === nameKey(l.firstName) && nameKey(p.surname) === nameKey(l.surname));
      return { ...l, suggestion: same.length === 1 ? same[0].id : null };
    });
  const linked = all
    .filter((l) => l.personId)
    .map((l) => {
      const p = byId.get(l.personId!)!;
      return { ...l, personName: `${p.firstName} ${p.surname}`, differs: namesDiffer(l, p), valid: isValidLicence(l, today) };
    });
  const validOwners = new Set(linked.filter((l) => l.valid).map((l) => l.personId));
  const holders = new Set(linked.map((l) => l.personId));
  const teamNames = await teamNamesByPerson(d1, today);
  const missing = (await currentAdherents(d1, today))
    .map((r) => r.person)
    .filter((p) => !validOwners.has(p.id))
    .map((p) => ({
      id: p.id,
      name: `${p.firstName} ${p.surname}`,
      teams: teamNames.get(p.id) ?? [],
      reason: holders.has(p.id) ? ("expired" as const) : ("none" as const),
    }));
  return { people: everyone.map((p) => ({ id: p.id, name: `${p.firstName} ${p.surname}` })), unlinked, linked, missing };
}

// What on a Licence differs from its linked person record.
export async function licenceDifferences(d1: D1Database, licence: { personId: string | null; firstName: string; surname: string; birthDate: string | null }) {
  if (!licence.personId) return [];
  const [p] = await drizzle(d1).select().from(people).where(eq(people.id, licence.personId));
  return p ? differences(licence, p) : [];
}

// An Adherent's own Licences: number, names, state and dates, never the contact data.
export async function listOwnLicences(d1: D1Database, personId: string) {
  return drizzle(d1)
    .select({
      number: licences.number,
      firstName: licences.firstName,
      surname: licences.surname,
      state: licences.state,
      validFrom: licences.validFrom,
      validUntil: licences.validUntil,
    })
    .from(licences)
    .where(eq(licences.personId, personId))
    .orderBy(asc(licences.validUntil));
}


export type LicenceName = { number: string; firstName: string; surname: string };
export type CaptainLicences = {
  team: { name: string; players: LicenceName[] } | null;
  others: (LicenceName & { team: string | null })[];
};

const fullName = (l: LicenceName) => `${l.firstName} ${l.surname}`;
const byName = (a: LicenceName, b: LicenceName) => fullName(a).localeCompare(fullName(b), "fr", { sensitivity: "base" });

// For the paper Match Sheet: names as on the Licence and the number, no state, dates or contact data.
// "team": the viewer's own 7-a-side Team (none for an Admin who captains none). "others": every other Licence.
export async function getCaptainLicences(d1: D1Database, personId: string, today: string): Promise<CaptainLicences> {
  const db = drizzle(d1);
  const [own] = await db
    .select({ id: teams.id, name: teams.name, captainId: teams.captainId })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(eq(seasons.isCurrent, true), eq(teams.format, "seven"), eq(teams.captainId, personId)))
    .orderBy(asc(teams.name))
    .limit(1);
  const all = await db
    .select({ number: licences.number, firstName: licences.firstName, surname: licences.surname, personId: licences.personId })
    .from(licences);
  const members = own
    ? new Set((await db.select({ id: teamPlayers.personId }).from(teamPlayers).where(eq(teamPlayers.teamId, own.id))).map((r) => r.id).concat(own.captainId ? [own.captainId] : []))
    : new Set<string>();
  const teamsOf = await teamNamesByPerson(d1, today);
  const strip = ({ number, firstName, surname }: (typeof all)[number]): LicenceName => ({ number, firstName, surname });
  return {
    team: own ? { name: own.name, players: all.filter((l) => l.personId && members.has(l.personId)).map(strip).sort(byName) } : null,
    others: all
      .filter((l) => !l.personId || !members.has(l.personId))
      .map((l) => ({ ...strip(l), team: l.personId ? (teamsOf.get(l.personId) ?? []).join(", ") || null : null }))
      .sort(byName),
  };
}
