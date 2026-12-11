// The viewer module: who the person is and what they may do.
// Routes ask it at the start of each loader and action. Domain functions that check a right ask it too.
import { env } from "cloudflare:workers";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { createAuth } from "./auth.server";
import { memberships, people, seasons, sessionLeads, teamPlayers, teams, type Format } from "./db/schema";
import { mailerFor } from "./mail.server";
import { activeMembership } from "./memberships.server";
import type { NavAccess } from "./panel";
import { isCurrentSeason, today } from "./seasons.server";

export type View = "visitor" | "adherent" | "admin";

// A signed-in person. A signed-out person has no Viewer (null).
export type Viewer = { view: View; personId: string | null; isSevenCaptain: boolean; isSessionLead: boolean };

// Who may do what. Each right names the people who have it.
const RIGHTS = {
  // Adherents and Admins: the Adherent pages.
  adherent: (v) => v.view === "adherent" || v.view === "admin",
  // Admins: the Admin pages, Fields, Shoe advice, Sections, Admin Notes, the Vault, the cancel of a Monday Session.
  admin: (v) => v.view === "admin",
  // 7-a-side Captains of the current Season and Admins: the Licences of all Adherents.
  licences: (v) => v.view === "admin" || (v.view === "adherent" && v.isSevenCaptain),
  // Session Leads of the current Season and Admins: Monday Registrations and Invitations.
  sessions: (v) => v.view === "admin" || v.isSessionLead,
} satisfies Record<string, (viewer: Viewer) => boolean>;

export type Right = keyof typeof RIGHTS;

export const can = (viewer: Viewer | null, right: Right) => viewer !== null && RIGHTS[right](viewer);

// The root error page turns these into the sign-in-required and 403 states.
export function signInRequired() {
  return new Response("Unauthorized", { status: 401 });
}

const forbidden = () => new Response("Forbidden", { status: 403 });

export function accessDenied(view: View | null) {
  return view === null ? signInRequired() : forbidden();
}

// For a domain function that knows only the view: 403 with no right.
function requireView(view: View | null, right: "adherent" | "admin") {
  if (!view || !RIGHTS[right]({ view, personId: null, isSevenCaptain: false, isSessionLead: false })) throw new Response(null, { status: 403 });
}

export const requireAdherentView = (view: View | null) => requireView(view, "adherent");
export const requireAdminView = (view: View | null) => requireView(view, "admin");

const isCaptain = (personId: string) => or(eq(teams.captainId, personId), eq(teams.captain2Id, personId));

async function isSevenCaptain(d1: D1Database, personId: string): Promise<boolean> {
  const rows = await drizzle(d1)
    .select({ id: teams.id })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, eq(teams.format, "seven"), isCaptain(personId)));
  return rows.length > 0;
}

// A Session Lead of the current Season who still has a current Membership.
async function isSessionLead(d1: D1Database, personId: string, today: string): Promise<boolean> {
  const rows = await drizzle(d1)
    .select({ id: memberships.id })
    .from(sessionLeads)
    .innerJoin(seasons, eq(seasons.id, sessionLeads.seasonId))
    .innerJoin(memberships, and(eq(memberships.personId, sessionLeads.personId), eq(memberships.seasonId, sessionLeads.seasonId)))
    .where(and(eq(sessionLeads.personId, personId), isCurrentSeason, activeMembership(today)));
  return rows.length > 0;
}

// The Viewer of a signed-in email. A person with no current Membership is a Visitor; an Admin needs no Membership.
export async function viewerFor(d1: D1Database, email: string, today: string): Promise<Viewer> {
  const db = drizzle(d1);
  const [person] = await db
    .select({ id: people.id, isAdmin: people.isAdmin })
    .from(people)
    .where(sql`lower(${people.email}) = ${email.toLowerCase()}`);
  if (!person) return { view: "visitor", personId: null, isSevenCaptain: false, isSessionLead: false };
  const [membership] = person.isAdmin
    ? []
    : await db
        .select({ id: memberships.id })
        .from(memberships)
        .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
        .where(and(eq(memberships.personId, person.id), isCurrentSeason, activeMembership(today)));
  const view: View = person.isAdmin ? "admin" : membership ? "adherent" : "visitor";
  if (view === "visitor") return { view, personId: person.id, isSevenCaptain: false, isSessionLead: false };
  return { view, personId: person.id, isSevenCaptain: await isSevenCaptain(d1, person.id), isSessionLead: await isSessionLead(d1, person.id, today) };
}

export async function viewFor(d1: D1Database, email: string, today: string): Promise<View> {
  return (await viewerFor(d1, email, today)).view;
}

export function authFor(request: Request) {
  return createAuth(env, new URL(request.url).origin, mailerFor(env));
}

const viewers = new WeakMap<Request, Promise<Viewer | null>>();

// Built once per request.
export function getViewer(request: Request): Promise<Viewer | null> {
  let viewer = viewers.get(request);
  if (!viewer) {
    viewer = authFor(request)
      .api.getSession({ headers: request.headers })
      .then((session) => (session ? viewerFor(env.DB, session.user.email, today()) : null));
    viewers.set(request, viewer);
  }
  return viewer;
}

export async function currentView(request: Request): Promise<View | null> {
  return (await getViewer(request))?.view ?? null;
}

// The one check of a route: 401 for a signed-out person, 403 for a person with no right.
export async function requireRight(request: Request, right: Right): Promise<Viewer & { view: "adherent" | "admin"; personId: string }> {
  const viewer = await getViewer(request);
  if (!viewer) throw signInRequired();
  if (!can(viewer, right) || viewer.view === "visitor" || !viewer.personId) throw forbidden();
  return { ...viewer, view: viewer.view, personId: viewer.personId };
}

export type RoleLabel =
  | { kind: "admin" }
  | { kind: "captain"; teams: { format: Format; name: string }[] }
  | { kind: "free" };

// What the navbar shows under a signed-in person's name. A player who is not Captain gets nothing.
export async function roleLabel(d1: D1Database, personId: string, isAdmin: boolean): Promise<RoleLabel | null> {
  if (isAdmin) return { kind: "admin" };
  const db = drizzle(d1);
  const captained = await db
    .select({ format: teams.format, name: teams.name })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, isCaptain(personId)))
    .orderBy(asc(teams.format), asc(teams.name));
  if (captained.length) return { kind: "captain", teams: captained };
  const playing = await db
    .select({ id: teams.id })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, eq(teamPlayers.personId, personId)));
  return playing.length ? null : { kind: "free" };
}

// Which sidebar links a person gets. Admins see every calendar; Licences are for 7-a-side Captains.
export async function navAccess(d1: D1Database, personId: string, isAdmin: boolean): Promise<Omit<NavAccess, "sessions">> {
  const db = drizzle(d1);
  const captained = await db
    .select({ format: teams.format })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, isCaptain(personId)));
  const playing = await db
    .select({ format: teams.format })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, eq(teamPlayers.personId, personId)));
  return {
    licences: captained.some((t) => t.format === "seven"),
    calendarFive: isAdmin || [...captained, ...playing].some((t) => t.format === "five"),
    calendarSeven: isAdmin || [...captained, ...playing].some((t) => t.format === "seven"),
  };
}

// The name, role label and sidebar links the shell shows. Only Adherents and Admins have one.
export async function currentIdentity(request: Request): Promise<{ name: string; role: RoleLabel | null; nav: NavAccess } | null> {
  const viewer = await getViewer(request);
  if (!viewer?.personId || viewer.view === "visitor") return null;
  const [person] = await drizzle(env.DB).select({ firstName: people.firstName, surname: people.surname }).from(people).where(eq(people.id, viewer.personId));
  if (!person) return null;
  const isAdmin = viewer.view === "admin";
  return {
    name: `${person.firstName} ${person.surname}`,
    role: await roleLabel(env.DB, viewer.personId, isAdmin),
    nav: { ...(await navAccess(env.DB, viewer.personId, isAdmin)), sessions: viewer.isSessionLead },
  };
}
