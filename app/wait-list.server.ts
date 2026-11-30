import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { HelloAssoClient } from "./helloasso.server";
import { memberships, people, seasons, sundayTournaments, tournamentParticipations, waitListEntries } from "./db/schema";
import type { Mailer } from "./mail.server";
import { personForPayer, type TournamentError } from "./tournaments.server";
import { followsWomenRule, invitationMail, orderWaitList } from "./wait-list";

export type WaitListImportResult = { waiting: number; known: number; women: number; ambiguous: number };

export async function importWaitList(
  d1: D1Database,
  client: HelloAssoClient,
  tournamentId: string,
): Promise<WaitListImportResult | { error: TournamentError }> {
  const db = drizzle(d1);
  const [tournament] = await db.select().from(sundayTournaments).where(eq(sundayTournaments.id, tournamentId));
  if (!tournament) return { error: "tournament" };
  if (!tournament.registrationFormSlug) return { error: "formSlug" };
  const result: WaitListImportResult = { waiting: 0, known: 0, women: 0, ambiguous: 0 };
  for (const r of await client.listEventRegistrations(tournament.registrationFormSlug)) {
    if (!r.free) continue;
    const person = await personForPayer(d1, { id: r.id, amountCents: 0, date: r.registeredAt, payer: r.payer, teamPreference: null, playerLevel: null, regularity: null, priceName: null });
    if (!person) {
      result.ambiguous++;
      continue;
    }
    const [row] = await db
      .select({ gender: people.gender, membership: memberships.id })
      .from(people)
      .leftJoin(memberships, and(eq(memberships.personId, people.id), eq(memberships.seasonId, tournament.seasonId)))
      .where(eq(people.id, person.id));
    if (row?.membership && followsWomenRule(row.gender)) {
      result.women++;
      continue;
    }
    const added = await db
      .insert(waitListEntries)
      .values({ id: crypto.randomUUID(), tournamentId, personId: person.id, registeredAt: r.registeredAt })
      .onConflictDoNothing()
      .returning({ id: waitListEntries.id });
    if (added.length) result.waiting++;
    else result.known++;
  }
  return result;
}

// The Season whose Sunday Tournament counts apply: the previous one for the first Sunday Tournament of a Season.
async function countingSeasonId(d1: D1Database, tournament: typeof sundayTournaments.$inferSelect): Promise<string> {
  const db = drizzle(d1);
  const [earlier] = await db
    .select({ id: sundayTournaments.id })
    .from(sundayTournaments)
    .where(and(eq(sundayTournaments.seasonId, tournament.seasonId), lt(sundayTournaments.date, tournament.date)))
    .limit(1);
  if (earlier) return tournament.seasonId;
  const [season] = await db.select({ startDate: seasons.startDate }).from(seasons).where(eq(seasons.id, tournament.seasonId));
  const [previous] = await db
    .select({ id: seasons.id })
    .from(seasons)
    .where(lt(seasons.startDate, season?.startDate ?? ""))
    .orderBy(desc(seasons.startDate))
    .limit(1);
  return previous?.id ?? tournament.seasonId;
}

export async function getWaitList(d1: D1Database, tournamentId: string) {
  const db = drizzle(d1);
  const [tournament] = await db.select().from(sundayTournaments).where(eq(sundayTournaments.id, tournamentId));
  if (!tournament) return null;
  const [previous] = await db
    .select({ id: sundayTournaments.id })
    .from(sundayTournaments)
    .where(and(eq(sundayTournaments.status, "scheduled"), lt(sundayTournaments.date, tournament.date)))
    .orderBy(desc(sundayTournaments.date))
    .limit(1);
  const notPicked = new Set(
    previous
      ? (
          await db
            .select({ personId: waitListEntries.personId })
            .from(waitListEntries)
            .where(and(eq(waitListEntries.tournamentId, previous.id), eq(waitListEntries.status, "waiting")))
        ).map((r) => r.personId)
      : [],
  );
  const seasonId = await countingSeasonId(d1, tournament);
  const counts = new Map(
    (
      await db
        .select({ personId: tournamentParticipations.personId, n: sql<number>`count(*)` })
        .from(tournamentParticipations)
        .innerJoin(sundayTournaments, eq(sundayTournaments.id, tournamentParticipations.tournamentId))
        .where(eq(sundayTournaments.seasonId, seasonId))
        .groupBy(tournamentParticipations.personId)
    ).map((r) => [r.personId, r.n]),
  );
  const rows = await db
    .select({
      id: waitListEntries.id,
      personId: people.id,
      firstName: people.firstName,
      surname: people.surname,
      email: people.email,
      registeredAt: waitListEntries.registeredAt,
      status: waitListEntries.status,
    })
    .from(waitListEntries)
    .innerJoin(people, eq(people.id, waitListEntries.personId))
    .where(eq(waitListEntries.tournamentId, tournamentId))
    .orderBy(asc(people.surname), asc(people.firstName));
  const paid = new Set(
    (
      await db
        .select({ personId: tournamentParticipations.personId })
        .from(tournamentParticipations)
        .where(eq(tournamentParticipations.tournamentId, tournamentId))
    ).map((r) => r.personId),
  );
  const withRank = rows.map((r) => ({ ...r, sundays: counts.get(r.personId) ?? 0, carriedOver: notPicked.has(r.personId), paid: paid.has(r.personId) }));
  return {
    waiting: orderWaitList(withRank.filter((r) => r.status === "waiting")),
    invited: withRank.filter((r) => r.status === "invited"),
  };
}

export type InviteResult = { invited: number; noEmail: number } | { error: TournamentError | "entry" };

export async function inviteFromWaitList(
  d1: D1Database,
  mailer: Mailer,
  tournamentId: string,
  entryIds: string[],
  formUrl: string,
): Promise<InviteResult> {
  const db = drizzle(d1);
  const [tournament] = await db.select().from(sundayTournaments).where(eq(sundayTournaments.id, tournamentId));
  if (!tournament) return { error: "tournament" };
  if (!tournament.paymentFormSlug) return { error: "formSlug" };
  if (!entryIds.length) return { invited: 0, noEmail: 0 };
  const rows = await db
    .select({ id: waitListEntries.id, email: people.email })
    .from(waitListEntries)
    .innerJoin(people, eq(people.id, waitListEntries.personId))
    .where(and(eq(waitListEntries.tournamentId, tournamentId), eq(waitListEntries.status, "waiting"), inArray(waitListEntries.id, entryIds)));
  const mail = invitationMail(tournament.date, formUrl);
  const result = { invited: 0, noEmail: 0 };
  for (const row of rows) {
    if (!row.email) {
      result.noEmail++;
      continue;
    }
    await mailer.send({ to: row.email, ...mail });
    await db.update(waitListEntries).set({ status: "invited" }).where(eq(waitListEntries.id, row.id));
    result.invited++;
  }
  return result;
}

// A man who does not pay is removed; he is not proposed again for this Sunday Tournament.
export async function removeFromWaitList(d1: D1Database, entryId: string): Promise<{ error?: "entry" }> {
  const db = drizzle(d1);
  const [row] = await db.select({ id: waitListEntries.id }).from(waitListEntries).where(eq(waitListEntries.id, entryId));
  if (!row) return { error: "entry" };
  await db.update(waitListEntries).set({ status: "removed" }).where(eq(waitListEntries.id, entryId));
  return {};
}

// A man who does not pay is removed and the next man on the Wait List is invited in his place.
export async function replaceInvited(
  d1: D1Database,
  mailer: Mailer,
  tournamentId: string,
  entryId: string,
  formUrl: string,
): Promise<InviteResult> {
  const removed = await removeFromWaitList(d1, entryId);
  if (removed.error) return { error: removed.error };
  const next = (await getWaitList(d1, tournamentId))?.waiting[0];
  if (!next) return { invited: 0, noEmail: 0 };
  return inviteFromWaitList(d1, mailer, tournamentId, [next.id], formUrl);
}
