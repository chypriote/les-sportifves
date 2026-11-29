import { env } from "cloudflare:workers";
import { createAuth } from "./auth.server";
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
