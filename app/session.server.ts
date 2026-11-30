import { env } from "cloudflare:workers";
import { createAuth } from "./auth.server";
import { mailerFor } from "./mail.server";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { people } from "./db/schema";
import type { NavAccess } from "./panel";
import { isSevenCaptain, navAccess, roleLabel, type RoleLabel } from "./teams.server";
import { isSessionLead } from "./sessions.server";
import { viewerByEmail, type View } from "./views.server";

export function authFor(request: Request) {
  return createAuth(env, new URL(request.url).origin, mailerFor(env));
}

// The root error page turns these into the sign-in-required and 403 states.
export function signInRequired() {
  return new Response("Unauthorized", { status: 401 });
}

export function accessDenied(view: View | null) {
  return view === null ? signInRequired() : new Response("Forbidden", { status: 403 });
}

export const today = () => new Date().toISOString().slice(0, 10);

async function currentViewer(request: Request): Promise<{ view: View; personId: string | null } | null> {
  const session = await authFor(request).api.getSession({ headers: request.headers });
  if (!session) return null;
  return viewerByEmail(env.DB, session.user.email, today());
}

export async function currentView(request: Request): Promise<View | null> {
  return (await currentViewer(request))?.view ?? null;
}

// The name, role label and sidebar links the shell shows. Only Adherents and Admins have one.
export async function currentIdentity(request: Request): Promise<{ name: string; role: RoleLabel | null; nav: NavAccess } | null> {
  const viewer = await currentViewer(request);
  if (!viewer?.personId || viewer.view === "visitor") return null;
  const [person] = await drizzle(env.DB).select({ firstName: people.firstName, surname: people.surname }).from(people).where(eq(people.id, viewer.personId));
  if (!person) return null;
  const isAdmin = viewer.view === "admin";
  return {
    name: `${person.firstName} ${person.surname}`,
    role: await roleLabel(env.DB, viewer.personId, isAdmin),
    nav: await navAccess(env.DB, viewer.personId, isAdmin),
  };
}

// Adherents and Admins only; a signed-out person goes to sign-in, a Visitor gets a 403.
export async function requireAdherent(request: Request): Promise<{ view: "adherent" | "admin"; personId: string }> {
  const viewer = await currentViewer(request);
  if (viewer && viewer.view !== "visitor" && viewer.personId) return { view: viewer.view, personId: viewer.personId };
  if (viewer === null) {
    throw signInRequired();
  }
  throw new Response("Forbidden", { status: 403 });
}

export async function requireAdmin(request: Request): Promise<void> {
  const view = await currentView(request);
  if (view === "admin") return;
  if (view === null) {
    throw signInRequired();
  }
  throw new Response("Forbidden", { status: 403 });
}

export async function requireAdminPerson(request: Request): Promise<{ id: string }> {
  const viewer = await currentViewer(request);
  if (viewer?.view === "admin" && viewer.personId) return { id: viewer.personId };
  await requireAdmin(request);
  throw new Response("Forbidden", { status: 403 });
}

// 7-a-side Captains of the current Season, and Admins.
export async function requireSevenCaptain(request: Request): Promise<string> {
  const { view, personId } = await requireAdherent(request);
  if (view === "admin" || (await isSevenCaptain(env.DB, personId))) return personId;
  throw new Response("Forbidden", { status: 403 });
}
// Admins and Session Leads of the current Season. A signed-out person goes to sign-in, anyone else gets a 403.
export async function requireSessionAccess(request: Request): Promise<{ personId: string; isAdmin: boolean }> {
  const viewer = await currentViewer(request);
  if (viewer === null) {
    throw signInRequired();
  }
  if (viewer.personId) {
    if (viewer.view === "admin") return { personId: viewer.personId, isAdmin: true };
    if (await isSessionLead(env.DB, viewer.personId, today())) return { personId: viewer.personId, isAdmin: false };
  }
  throw new Response("Forbidden", { status: 403 });
}

export async function hasSessionAccess(request: Request): Promise<boolean> {
  const viewer = await currentViewer(request);
  if (!viewer?.personId) return false;
  return viewer.view === "admin" || (await isSessionLead(env.DB, viewer.personId, today()));
}
