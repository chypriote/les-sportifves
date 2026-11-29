import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import { fr } from "./i18n/fr";
import type { Mailer } from "./mail.server";
import * as schema from "./db/schema";

export const MAGIC_LINK_MINUTES = 15;
// Browsers cap a cookie at 400 days; Better Auth renews the session each day it is used.
const SESSION_SECONDS = 399 * 24 * 60 * 60;

export function createAuth(env: Cloudflare.Env, origin: string, mailer: Mailer) {
  return betterAuth({
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(drizzle(env.DB), { provider: "sqlite", schema }),
    // Sign-in lasts until sign-out (renewed on use, 400 days max for a cookie). No cookie cache. The session cookie is the only cookie, so no cookie cache.
    session: { expiresIn: SESSION_SECONDS },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_MINUTES * 60,
        async sendMagicLink({ email, url }) {
          await mailer.send({
            to: email,
            subject: fr["mail.signIn.subject"],
            text: fr["mail.signIn.body"].replace("{url}", url).replace("{minutes}", String(MAGIC_LINK_MINUTES)),
          });
        },
      }),
    ],
  });
}
