import { redirect } from "react-router";
import { env } from "cloudflare:workers";
import { createAuth } from "./auth.server";
import { langFromPath } from "./i18n";
import { consoleMailer } from "./mail.server";
import { isSevenCaptain } from "./teams.server";
import { viewerFor, type View } from "./views.server";

export function authFor(request: Request) {
  return createAuth(env, new URL(request.url).origin, consoleMailer);
}

export const today = () => new Date().toISOString().slice(0, 10);

async function currentViewer(request: Request): Promise<{ view: View; personId: string | null } | null> {
  const session = await authFor(request).api.getSession({ headers: request.headers });
  if (!session) return null;
  return viewerFor(env.DB, session.user.email, today());
}

export async function currentView(request: Request): Promise<View | null> {
  return (await currentViewer(request))?.view ?? null;
}

// Adherents and Admins only; a signed-out person goes to sign-in, a Visitor gets a 403.
export async function requireAdherent(request: Request): Promise<{ view: "adherent" | "admin"; personId: string }> {
  const viewer = await currentViewer(request);
  if (viewer && viewer.view !== "visitor" && viewer.personId) return { view: viewer.view, personId: viewer.personId };
  if (viewer === null) {
    const lang = langFromPath(new URL(request.url).pathname);
    throw redirect(lang === "en" ? "/en/sign-in" : "/sign-in");
  }
  throw new Response("Forbidden", { status: 403 });
}

export async function requireAdmin(request: Request): Promise<void> {
  const view = await currentView(request);
  if (view === "admin") return;
  if (view === null) {
    const lang = langFromPath(new URL(request.url).pathname);
    throw redirect(lang === "en" ? "/en/sign-in" : "/sign-in");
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
export async function requireSevenCaptain(request: Request): Promise<void> {
  const { view, personId } = await requireAdherent(request);
  if (view === "admin" || (await isSevenCaptain(env.DB, personId))) return;
  throw new Response("Forbidden", { status: 403 });
}
