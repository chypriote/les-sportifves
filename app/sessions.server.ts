import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { shortNames } from "./adherents";
import { memberships, mondayRegistrations, mondaySessions, people, seasons, sessionLeads } from "./db/schema";
import { mondaysBetween } from "./sessions";

export type SessionError = "notAdherent" | "sessionCancelled" | "noMembership";

const currentMembership = (today: string) => or(isNull(memberships.endDate), gt(memberships.endDate, today));

// A Draft Season has no Sessions: only the current Season gets them.
export async function ensureSessions(d1: D1Database): Promise<void> {
  const db = drizzle(d1);
  const [season] = await db.select().from(seasons).where(eq(seasons.isCurrent, true));
  if (!season) return;
  const rows = mondaysBetween(season.startDate, season.endDate).map((date) => ({
    id: crypto.randomUUID(),
    seasonId: season.id,
    date,
  }));
  for (let i = 0; i < rows.length; i += 20) await db.insert(mondaySessions).values(rows.slice(i, i + 20)).onConflictDoNothing();
}

export async function listSessions(d1: D1Database) {
  return drizzle(d1)
    .select({ id: mondaySessions.id, date: mondaySessions.date, cancelled: mondaySessions.cancelled })
    .from(mondaySessions)
    .innerJoin(seasons, eq(seasons.id, mondaySessions.seasonId))
    .where(eq(seasons.isCurrent, true))
    .orderBy(asc(mondaySessions.date));
}

export async function cancelSession(d1: D1Database, id: string) {
  await drizzle(d1).update(mondaySessions).set({ cancelled: true }).where(eq(mondaySessions.id, id));
}

// The role needs a current Membership for that Season.
export async function setSessionLead(
  d1: D1Database,
  personId: string,
  seasonId: string,
  isLead: boolean,
  today: string,
): Promise<{ error?: "noMembership" }> {
  const db = drizzle(d1);
  if (!isLead) {
    await db.delete(sessionLeads).where(and(eq(sessionLeads.personId, personId), eq(sessionLeads.seasonId, seasonId)));
    return {};
  }
  const [m] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.personId, personId), eq(memberships.seasonId, seasonId), currentMembership(today)));
  if (!m) return { error: "noMembership" };
  await db.insert(sessionLeads).values({ personId, seasonId }).onConflictDoNothing();
  return {};
}

// A Session Lead of the current Season who still has a current Membership.
export async function isSessionLead(d1: D1Database, personId: string, today: string): Promise<boolean> {
  const rows = await drizzle(d1)
    .select({ id: memberships.id })
    .from(sessionLeads)
    .innerJoin(seasons, eq(seasons.id, sessionLeads.seasonId))
    .innerJoin(memberships, and(eq(memberships.personId, sessionLeads.personId), eq(memberships.seasonId, sessionLeads.seasonId)))
    .where(and(eq(sessionLeads.personId, personId), eq(seasons.isCurrent, true), currentMembership(today)));
  return rows.length > 0;
}


async function getSession(d1: D1Database, id: string) {
  const [s] = await drizzle(d1)
    .select({ id: mondaySessions.id, date: mondaySessions.date, cancelled: mondaySessions.cancelled, isCurrent: seasons.isCurrent })
    .from(mondaySessions)
    .innerJoin(seasons, eq(seasons.id, mondaySessions.seasonId))
    .where(eq(mondaySessions.id, id));
  return s;
}

export async function registerAdherent(
  d1: D1Database,
  sessionId: string,
  personId: string,
  today: string,
): Promise<{ error?: SessionError }> {
  const session = await getSession(d1, sessionId);
  if (!session?.isCurrent) throw new Response("Not found", { status: 404 });
  if (session.cancelled) return { error: "sessionCancelled" };
  const [adherent] = await currentAdherentIds(d1, today, personId);
  if (!adherent) return { error: "notAdherent" };
  await drizzle(d1)
    .insert(mondayRegistrations)
    .values({ id: crypto.randomUUID(), sessionId, personId, createdAt: new Date().toISOString() })
    .onConflictDoNothing();
  return {};
}

export async function unregister(d1: D1Database, sessionId: string, personId: string) {
  await drizzle(d1)
    .delete(mondayRegistrations)
    .where(and(eq(mondayRegistrations.sessionId, sessionId), eq(mondayRegistrations.personId, personId)));
}

async function currentAdherentIds(d1: D1Database, today: string, personId?: string) {
  return drizzle(d1)
    .select({ id: memberships.personId })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(
      and(eq(seasons.isCurrent, true), currentMembership(today), personId ? eq(memberships.personId, personId) : undefined),
    );
}

export async function listRegistered(d1: D1Database, sessionId: string) {
  return drizzle(d1)
    .select({ personId: mondayRegistrations.personId, createdAt: mondayRegistrations.createdAt })
    .from(mondayRegistrations)
    .where(eq(mondayRegistrations.sessionId, sessionId))
    .orderBy(asc(mondayRegistrations.createdAt), asc(mondayRegistrations.id));
}

export async function getSessionPage(d1: D1Database, sessionId: string, today: string) {
  const session = await getSession(d1, sessionId);
  if (!session?.isCurrent) return null;
  const db = drizzle(d1);
  const registered = await listRegistered(d1, sessionId);
  const adherentIds = (await currentAdherentIds(d1, today)).map((r) => r.id);
  const everyone = await db
    .select({ id: people.id, firstName: people.firstName, surname: people.surname })
    .from(people)
    .where(inArray(people.id, [...new Set([...adherentIds, ...registered.map((r) => r.personId)])]));
  const names = shortNames(everyone);
  const registeredIds = registered.map((r) => r.personId);
  return {
    session,
    registered: registered.map((r) => ({ ...r, name: names.get(r.personId) ?? r.personId })),
    candidates: everyone
      .filter((p) => adherentIds.includes(p.id) && !registeredIds.includes(p.id))
      .sort((a, b) => a.firstName.localeCompare(b.firstName) || a.surname.localeCompare(b.surname))
      .map((p) => ({ id: p.id, name: names.get(p.id)! })),
  };
}
