import { redirect } from "react-router";
import { env } from "cloudflare:workers";
import { createAuth } from "./auth.server";
import { langFromPath } from "./i18n";
import { consoleMailer } from "./mail.server";
import { viewFor, type View } from "./views.server";

export function authFor(request: Request) {
  return createAuth(env, new URL(request.url).origin, consoleMailer);
}

export async function currentView(request: Request): Promise<View | null> {
  const session = await authFor(request).api.getSession({ headers: request.headers });
  if (!session) return null;
  return viewFor(env.DB, session.user.email, new Date().toISOString().slice(0, 10));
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
