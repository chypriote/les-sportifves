import { and, asc, count, eq, gte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { HelloAssoClient, HelloAssoPayment } from "./helloasso.server";
import { fields, memberships, payments, people, seasons, settings, sundayTeams, sundayTournaments, tournamentParticipations, waitListEntries } from "./db/schema";
import { peopleWithEmail } from "./payments.server";
import { createPerson } from "./people.server";
import { shortNames } from "./adherents";
import { isTime } from "./calendar";
import { firstSundays, formSlugFromLink } from "./tournaments";

export type TournamentError = "tournament" | "season" | "date" | "field" | "status" | "formSlug" | "formLink" | "time" | "person" | "participation";
export type TournamentImportResult = { created: number; guests: number; skipped: number; ambiguous: number };

const FIELD_KEY = "tournamentFieldId";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Makes the Sunday Tournaments the Season lacks; one an Admin moved or cancelled is not made again.
export async function ensureTournaments(d1: D1Database, seasonId: string): Promise<void> {
  const db = drizzle(d1);
  const [season] = await db.select().from(seasons).where(eq(seasons.id, seasonId));
  if (!season) return;
  const known = new Set((await db.select({ month: sundayTournaments.month }).from(sundayTournaments).where(eq(sundayTournaments.seasonId, seasonId))).map((r) => r.month));
  const [field] = [
    ...(await db.select({ id: fields.id }).from(fields).innerJoin(settings, eq(settings.value, fields.id)).where(eq(settings.key, FIELD_KEY))),
    ...(await db
      .select({ id: fields.id })
      .from(fields)
      .where(and(eq(fields.isUsed, true), eq(fields.fiveASide, true)))
      .orderBy(asc(fields.name))
      .limit(1)),
  ];
  for (const { month, date } of firstSundays(season.startDate, season.endDate)) {
    if (known.has(month)) continue;
    await db
      .insert(sundayTournaments)
      .values({ id: crypto.randomUUID(), seasonId, month, date, fieldId: field?.id ?? null })
      .onConflictDoNothing();
  }
}

async function getTournament(d1: D1Database, id: string) {
  const [row] = await drizzle(d1).select().from(sundayTournaments).where(eq(sundayTournaments.id, id));
  return row;
}

export async function getTournamentFieldId(d1: D1Database): Promise<string | null> {
  const [row] = await drizzle(d1).select({ value: settings.value }).from(settings).where(eq(settings.key, FIELD_KEY));
  return row?.value ?? null;
}

export const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

// Upcoming Sunday Tournaments follow the setting; past ones keep the Field they had.
export async function setTournamentField(d1: D1Database, fieldId: string, today = parisToday()): Promise<{ error?: TournamentError }> {
  const db = drizzle(d1);
  const [field] = await db.select({ id: fields.id }).from(fields).where(and(eq(fields.id, fieldId), eq(fields.isUsed, true)));
  if (!field) return { error: "field" };
  await db
    .insert(settings)
    .values({ key: FIELD_KEY, value: fieldId })
    .onConflictDoUpdate({ target: settings.key, set: { value: fieldId } });
  await db.update(sundayTournaments).set({ fieldId }).where(gte(sundayTournaments.date, today));
  return {};
}

export async function updateTournament(
  d1: D1Database,
  id: string,
  v: { date: string; status: string; startTime?: string; registrationFormLink: string; paymentFormLink: string },
): Promise<{ error?: TournamentError }> {
  if (!(await getTournament(d1, id))) return { error: "tournament" };
  if (!DATE.test(v.date) || Number.isNaN(Date.parse(v.date))) return { error: "date" };
  if (v.status !== "scheduled" && v.status !== "cancelled") return { error: "status" };
  const startTime = v.startTime?.trim();
  if (startTime && !isTime(startTime)) return { error: "time" };
  const links = [v.registrationFormLink, v.paymentFormLink].map((l) => l.trim());
  const slugs = links.map((l) => (l ? formSlugFromLink(l) : null));
  if (links.some((l, i) => l && !slugs[i])) return { error: "formLink" };
  await drizzle(d1)
    .update(sundayTournaments)
    .set({
      date: v.date,
      status: v.status,
      ...(startTime === undefined ? {} : { startTime: startTime || null }),
      registrationFormSlug: slugs[0],
      paymentFormSlug: slugs[1],
    })
    .where(eq(sundayTournaments.id, id));
  return {};
}

async function addParticipation(d1: D1Database, tournamentId: string, personId: string, paymentId: string | null) {
  await drizzle(d1)
    .insert(tournamentParticipations)
    .values({ id: crypto.randomUUID(), tournamentId, personId, paymentId })
    .onConflictDoNothing();
}

export async function addParticipant(d1: D1Database, tournamentId: string, personId: string): Promise<{ error?: TournamentError }> {
  if (!(await getTournament(d1, tournamentId))) return { error: "tournament" };
  const [person] = await drizzle(d1).select({ id: people.id }).from(people).where(eq(people.id, personId));
  if (!person) return { error: "person" };
  await addParticipation(d1, tournamentId, personId, null);
  return {};
}

export async function removeParticipation(d1: D1Database, id: string): Promise<{ error?: TournamentError }> {
  const [row] = await drizzle(d1).select({ id: tournamentParticipations.id }).from(tournamentParticipations).where(eq(tournamentParticipations.id, id));
  if (!row) return { error: "participation" };
  await drizzle(d1).delete(tournamentParticipations).where(eq(tournamentParticipations.id, id));
  return {};
}

// A payer already in the app is matched by email; any other payer becomes a Tournament Guest.
export async function personForPayer(d1: D1Database, p: HelloAssoPayment): Promise<{ id: string; guest: boolean } | null> {
  const found = await peopleWithEmail(d1, p.payer.email);
  if (found.length === 1) return { id: found[0], guest: false };
  if (found.length > 1 || !p.payer.email) return null;
  const created = await createPerson(d1, {
    firstName: p.payer.firstName || "-",
    surname: p.payer.lastName || "-",
    email: p.payer.email,
    phone: null,
    gender: null,
    birthDate: null,
    payerEmails: [],
  });
  return "id" in created ? { id: created.id, guest: true } : null;
}

export async function importParticipations(
  d1: D1Database,
  client: HelloAssoClient,
  tournamentId: string,
): Promise<TournamentImportResult | { error: TournamentError }> {
  const tournament = await getTournament(d1, tournamentId);
  if (!tournament) return { error: "tournament" };
  const slugs = [tournament.registrationFormSlug, tournament.paymentFormSlug].filter((s): s is string => !!s);
  if (!slugs.length) return { error: "formSlug" };
  const db = drizzle(d1);
  const result: TournamentImportResult = { created: 0, guests: 0, skipped: 0, ambiguous: 0 };
  for (const slug of slugs) {
    for (const p of await client.listEventPayments(slug)) {
      const [known] = await db.select({ id: payments.id }).from(payments).where(eq(payments.helloassoId, p.id));
      if (known) {
        result.skipped++;
        continue;
      }
      const person = await personForPayer(d1, p);
      if (!person) {
        result.ambiguous++;
        continue;
      }
      const id = crypto.randomUUID();
      await db.insert(payments).values({
        id,
        helloassoId: p.id,
        seasonId: tournament.seasonId,
        personId: person.id,
        amountCents: p.amountCents,
        paidAt: p.date,
        payerEmail: p.payer.email,
        payerFirstName: p.payer.firstName,
        payerSurname: p.payer.lastName,
        tournamentId,
      });
      await addParticipation(d1, tournamentId, person.id, id);
      result.created++;
      if (person.guest) result.guests++;
    }
  }
  return result;
}

export async function listTournaments(d1: D1Database, seasonId: string) {
  await ensureTournaments(d1, seasonId);
  return drizzle(d1)
    .select({
      id: sundayTournaments.id,
      date: sundayTournaments.date,
      status: sundayTournaments.status,
      startTime: sundayTournaments.startTime,
      fieldId: sundayTournaments.fieldId,
      fieldName: fields.name,
      registrationFormSlug: sundayTournaments.registrationFormSlug,
      paymentFormSlug: sundayTournaments.paymentFormSlug,
    })
    .from(sundayTournaments)
    .leftJoin(fields, eq(fields.id, sundayTournaments.fieldId))
    .where(eq(sundayTournaments.seasonId, seasonId))
    .orderBy(asc(sundayTournaments.date));
}

// listTournaments plus the number of participants and of people waiting, for the admin table.
export async function listTournamentsWithCounts(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const list = await listTournaments(d1, seasonId);
  const participants = await db
    .select({ id: tournamentParticipations.tournamentId, n: count() })
    .from(tournamentParticipations)
    .innerJoin(sundayTournaments, eq(sundayTournaments.id, tournamentParticipations.tournamentId))
    .where(eq(sundayTournaments.seasonId, seasonId))
    .groupBy(tournamentParticipations.tournamentId);
  const waiting = await db
    .select({ id: waitListEntries.tournamentId, n: count() })
    .from(waitListEntries)
    .innerJoin(sundayTournaments, eq(sundayTournaments.id, waitListEntries.tournamentId))
    .where(and(eq(sundayTournaments.seasonId, seasonId), eq(waitListEntries.status, "waiting")))
    .groupBy(waitListEntries.tournamentId);
  const of = (rows: { id: string; n: number }[]) => new Map(rows.map((r) => [r.id, r.n]));
  const [p, w] = [of(participants), of(waiting)];
  return list.map((t) => ({ ...t, participantCount: p.get(t.id) ?? 0, waitingCount: w.get(t.id) ?? 0 }));
}

export async function listSeasonChoices(d1: D1Database) {
  const all = await drizzle(d1).select({ id: seasons.id, name: seasons.name, isDraft: seasons.isDraft, startDate: seasons.startDate }).from(seasons);
  return all.filter((s) => !s.isDraft).sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export async function currentSeasonId(d1: D1Database): Promise<string | null> {
  const [season] = await drizzle(d1).select({ id: seasons.id }).from(seasons).where(eq(seasons.isCurrent, true));
  return season?.id ?? null;
}

export async function getTournamentPage(d1: D1Database, id: string) {
  const tournament = await getTournament(d1, id);
  if (!tournament) return null;
  const db = drizzle(d1);
  const participants = await db
    .select({
      id: tournamentParticipations.id,
      teamId: tournamentParticipations.teamId,
      personId: people.id,
      firstName: people.firstName,
      surname: people.surname,
      email: people.email,
      gender: people.gender,
      level: tournamentParticipations.level,
      playWith: tournamentParticipations.playWith,
      isAdherent: sql<number>`${memberships.id} is not null`.mapWith(Boolean),
      amountCents: payments.amountCents,
      paidAt: payments.paidAt,
    })
    .from(tournamentParticipations)
    .innerJoin(people, eq(people.id, tournamentParticipations.personId))
    .leftJoin(payments, eq(payments.id, tournamentParticipations.paymentId))
    .leftJoin(memberships, and(eq(memberships.personId, people.id), eq(memberships.seasonId, tournament.seasonId)))
    .where(eq(tournamentParticipations.tournamentId, id))
    .orderBy(asc(people.surname), asc(people.firstName));
  const everyone = await db.select({ id: people.id, firstName: people.firstName, surname: people.surname }).from(people).orderBy(asc(people.surname), asc(people.firstName));
  const teams = await db.select({ id: sundayTeams.id, name: sundayTeams.name }).from(sundayTeams).where(eq(sundayTeams.tournamentId, id)).orderBy(asc(sundayTeams.name));
  return { tournament, participants, teams, people: everyone };
}

// What an Adherent sees: who took part, by name only.
export async function listParticipantNames(d1: D1Database, seasonId: string) {
  const tournaments = await listTournaments(d1, seasonId);
  const rows = await drizzle(d1)
    .select({ tournamentId: tournamentParticipations.tournamentId, personId: people.id, firstName: people.firstName, surname: people.surname })
    .from(tournamentParticipations)
    .innerJoin(people, eq(people.id, tournamentParticipations.personId))
    .orderBy(asc(people.surname), asc(people.firstName));
  const names = shortNames([...new Map(rows.map((r) => [r.personId, { id: r.personId, firstName: r.firstName, surname: r.surname }])).values()]);
  return tournaments
    .filter((t) => t.status === "scheduled")
    .map((t) => ({ ...t, participants: rows.filter((r) => r.tournamentId === t.id).map((r) => names.get(r.personId) ?? "") }));
}

export async function listUsedFieldNames(d1: D1Database) {
  return drizzle(d1).select({ id: fields.id, name: fields.name }).from(fields).where(eq(fields.isUsed, true)).orderBy(asc(fields.name));
}

export async function listFieldNames(d1: D1Database) {
  return drizzle(d1).select({ id: fields.id, name: fields.name }).from(fields).orderBy(asc(fields.name));
}
