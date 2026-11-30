import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { shortNames } from "./adherents";
import {
  memberships,
  mondayInvitations,
  mondayRegistrations,
  mondaySessions,
  people,
  seasons,
  sessionLeads,
  settings,
} from "./db/schema";
import { activeMembership } from "./memberships.server";
import { mondaysBetween, pickBalanced, sideOf, tallySides } from "./sessions";

export type SessionError = "notAdherent" | "sessionCancelled" | "noMembership" | "invitationCount";

const DEFAULT_INVITATIONS = 15;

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

// invited: the size of the Invitation list, the only list every Adherent sees.
// Admins also see the Sessions of past Seasons, read only.
export async function listSessions(d1: D1Database, withPast = false) {
  return drizzle(d1)
    .select({
      id: mondaySessions.id,
      date: mondaySessions.date,
      cancelled: mondaySessions.cancelled,
      isCurrent: seasons.isCurrent,
      invited: sql<number>`(select count(*) from ${mondayInvitations} where ${mondayInvitations.sessionId} = ${mondaySessions.id})`,
    })
    .from(mondaySessions)
    .innerJoin(seasons, eq(seasons.id, mondaySessions.seasonId))
    .where(withPast ? eq(seasons.isDraft, false) : eq(seasons.isCurrent, true))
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
    .where(and(eq(memberships.personId, personId), eq(memberships.seasonId, seasonId), activeMembership(today)));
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
    .where(and(eq(sessionLeads.personId, personId), eq(seasons.isCurrent, true), activeMembership(today)));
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
      and(eq(seasons.isCurrent, true), activeMembership(today), personId ? eq(memberships.personId, personId) : undefined),
    );
}

export async function listRegistered(d1: D1Database, sessionId: string) {
  return drizzle(d1)
    .select({ personId: mondayRegistrations.personId, createdAt: mondayRegistrations.createdAt })
    .from(mondayRegistrations)
    .where(eq(mondayRegistrations.sessionId, sessionId))
    .orderBy(asc(mondayRegistrations.createdAt), asc(mondayRegistrations.id));
}

export async function getDefaultInvitations(d1: D1Database): Promise<number> {
  const [row] = await drizzle(d1).select().from(settings).where(eq(settings.key, "defaultInvitations"));
  return row ? Number(row.value) : DEFAULT_INVITATIONS;
}

export async function setDefaultInvitations(d1: D1Database, count: number): Promise<{ error?: "invitationCount" }> {
  if (!Number.isInteger(count) || count < 1) return { error: "invitationCount" };
  await drizzle(d1)
    .insert(settings)
    .values({ key: "defaultInvitations", value: String(count) })
    .onConflictDoUpdate({ target: settings.key, set: { value: String(count) } });
  return {};
}

// Invitations count as attended Sessions. The counts of a Session are those of the Sessions before it,
// in its Season, or in the Season of the last held Session when this is the Season's first Session.
async function countsBefore(d1: D1Database, seasonId: string, date: string, lastHeld?: { seasonId: string }) {
  const countSeason = lastHeld?.seasonId ?? seasonId;
  const rows = await drizzle(d1)
    .select({ personId: mondayInvitations.personId })
    .from(mondayInvitations)
    .innerJoin(mondaySessions, eq(mondaySessions.id, mondayInvitations.sessionId))
    .where(and(eq(mondaySessions.seasonId, countSeason), eq(mondaySessions.cancelled, false), lt(mondaySessions.date, date)));
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.personId, (counts.get(r.personId) ?? 0) + 1);
  return counts;
}

// leftOut: registered but not invited at the last held Session, which comes first in the order.
export async function orderedRegistered(d1: D1Database, sessionId: string) {
  const db = drizzle(d1);
  const [session] = await db
    .select({ date: mondaySessions.date, seasonId: mondaySessions.seasonId })
    .from(mondaySessions)
    .where(eq(mondaySessions.id, sessionId));
  if (!session) return [];
  const [lastHeld] = await db
    .select({ id: mondaySessions.id, seasonId: mondaySessions.seasonId })
    .from(mondaySessions)
    .where(and(eq(mondaySessions.cancelled, false), lt(mondaySessions.date, session.date)))
    .orderBy(desc(mondaySessions.date))
    .limit(1);
  const counts = await countsBefore(d1, session.seasonId, session.date, lastHeld);
  const leftOutIds = new Set<string>();
  if (lastHeld) {
    const [registeredThen, invitedThen] = await Promise.all([
      db.select({ personId: mondayRegistrations.personId }).from(mondayRegistrations).where(eq(mondayRegistrations.sessionId, lastHeld.id)),
      db.select({ personId: mondayInvitations.personId }).from(mondayInvitations).where(eq(mondayInvitations.sessionId, lastHeld.id)),
    ]);
    const invited = new Set(invitedThen.map((r) => r.personId));
    for (const r of registeredThen) if (!invited.has(r.personId)) leftOutIds.add(r.personId);
  }
  const registered = await listRegistered(d1, sessionId);
  const genders = registered.length
    ? await db.select({ id: people.id, gender: people.gender }).from(people).where(inArray(people.id, registered.map((r) => r.personId)))
    : [];
  const sideById = new Map(genders.map((g) => [g.id, sideOf(g.gender)]));
  const rows = registered.map((r) => ({
    ...r,
    side: sideById.get(r.personId) ?? null,
    leftOut: leftOutIds.has(r.personId),
    count: counts.get(r.personId) ?? 0,
  }));
  // listRegistered is already earliest registration first, and the sort is stable.
  return rows.sort((a, b) => Number(b.leftOut) - Number(a.leftOut) || a.count - b.count);
}

async function editableSession(d1: D1Database, sessionId: string) {
  const session = await getSession(d1, sessionId);
  if (!session?.isCurrent) throw new Response("Not found", { status: 404 });
  return session;
}

// Replaces the Invitation list with n people of the registered list, alternating women and men.
export async function inviteFirst(d1: D1Database, sessionId: string, n: number): Promise<{ error?: SessionError }> {
  const session = await editableSession(d1, sessionId);
  if (session.cancelled) return { error: "sessionCancelled" };
  const first = pickBalanced(await orderedRegistered(d1, sessionId), Math.max(0, n));
  const db = drizzle(d1);
  await db.delete(mondayInvitations).where(eq(mondayInvitations.sessionId, sessionId));
  if (first.length)
    await db.insert(mondayInvitations).values(first.map((r) => ({ id: crypto.randomUUID(), sessionId, personId: r.personId })));
  return {};
}

export async function addInvitation(
  d1: D1Database,
  sessionId: string,
  personId: string,
  today: string,
): Promise<{ error?: SessionError }> {
  const session = await editableSession(d1, sessionId);
  if (session.cancelled) return { error: "sessionCancelled" };
  const [adherent] = await currentAdherentIds(d1, today, personId);
  if (!adherent) return { error: "notAdherent" };
  await drizzle(d1)
    .insert(mondayInvitations)
    .values({ id: crypto.randomUUID(), sessionId, personId })
    .onConflictDoNothing();
  return {};
}

export async function removeInvitation(d1: D1Database, sessionId: string, personId: string): Promise<{ error?: SessionError }> {
  await editableSession(d1, sessionId);
  await drizzle(d1)
    .delete(mondayInvitations)
    .where(and(eq(mondayInvitations.sessionId, sessionId), eq(mondayInvitations.personId, personId)));
  return {};
}

export async function saveNote(d1: D1Database, sessionId: string, personId: string, note: string) {
  await editableSession(d1, sessionId);
  await drizzle(d1)
    .update(mondaySessions)
    .set({ note, noteSavedBy: personId, noteSavedAt: new Date().toISOString() })
    .where(eq(mondaySessions.id, sessionId));
}

type Viewer = { canEdit: boolean; isAdmin: boolean };

// A past Season's Session is for Admins to read; nothing in it can be changed.
export async function getSessionPage(d1: D1Database, sessionId: string, today: string, viewer: Viewer) {
  const session = await getSession(d1, sessionId);
  if (!session || (!session.isCurrent && !viewer.isAdmin)) return null;
  const db = drizzle(d1);
  const [row] = await db
    .select({ note: mondaySessions.note, noteSavedBy: mondaySessions.noteSavedBy, noteSavedAt: mondaySessions.noteSavedAt, seasonId: mondaySessions.seasonId })
    .from(mondaySessions)
    .where(eq(mondaySessions.id, sessionId));
  const invitations = await db
    .select({ personId: mondayInvitations.personId })
    .from(mondayInvitations)
    .where(eq(mondayInvitations.sessionId, sessionId));
  const registered = viewer.canEdit ? await orderedRegistered(d1, sessionId) : [];
  const adherentIds = (await currentAdherentIds(d1, today)).map((r) => r.id);
  const wanted = [
    ...new Set([...adherentIds, ...registered.map((r) => r.personId), ...invitations.map((r) => r.personId), ...(row.noteSavedBy ? [row.noteSavedBy] : [])]),
  ];
  const everyone = wanted.length
    ? await db.select({ id: people.id, firstName: people.firstName, surname: people.surname, gender: people.gender }).from(people).where(inArray(people.id, wanted))
    : [];
  const names = shortNames(everyone);
  const nameOf = (id: string) => names.get(id) ?? id;
  const sideById = new Map(everyone.map((p) => [p.id, sideOf(p.gender)]));
  const sideOfId = (id: string) => sideById.get(id) ?? null;
  const invitedIds = new Set(invitations.map((r) => r.personId));
  const registeredIds = new Set(registered.map((r) => r.personId));
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const adherents = everyone.filter((p) => adherentIds.includes(p.id));
  const page = {
    session,
    note: row.note ? { text: row.note, savedBy: row.noteSavedBy ? nameOf(row.noteSavedBy) : "", savedAt: row.noteSavedAt ?? "" } : null,
    invited: invitations
      .map((r) => ({ personId: r.personId, name: nameOf(r.personId), side: sideOfId(r.personId) }))
      .sort(byName)
      .map((r) => (viewer.canEdit ? r : { name: r.name, side: r.side })),
    tally: {
      invited: tallySides(invitations.map((r) => sideOfId(r.personId))),
      registered: tallySides(registered.map((r) => r.side)),
    },
    canEdit: viewer.canEdit,
    editable: viewer.canEdit && session.isCurrent,
    registered: registered.map((r) => ({ ...r, name: nameOf(r.personId), invited: invitedIds.has(r.personId) })),
    candidates: adherents
      .filter((p) => !registeredIds.has(p.id))
      .map((p) => ({ id: p.id, name: nameOf(p.id) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    invitable: adherents
      .filter((p) => !invitedIds.has(p.id))
      .map((p) => ({ id: p.id, name: nameOf(p.id) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
  if (!viewer.isAdmin) return { ...page, adherentCounts: undefined };
  const counts = await countsBefore(d1, row.seasonId, "9999-12-31");
  return {
    ...page,
    adherentCounts: adherents.map((p) => ({ personId: p.id, name: nameOf(p.id), count: counts.get(p.id) ?? 0 })).sort(byName),
  };
}
