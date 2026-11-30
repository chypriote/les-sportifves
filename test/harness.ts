// The shared test harness: a clean database, seed data, sign-in and route calls.
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { createAuth } from "../app/auth.server";
import { memberships, people, seasons } from "../app/db/schema";

export const ORIGIN = "https://example.test";
export const db = drizzle(env.DB);

// The database as the migrations leave it, with the content that they add.
export const migrate = () => applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// Applies the migrations and empties every table. The foreign keys are checked once, at the end.
export async function resetDb() {
  await migrate();
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations'",
  ).all<{ name: string }>();
  await env.DB.batch([
    env.DB.prepare("PRAGMA defer_foreign_keys = ON"),
    ...results.map((t) => env.DB.prepare(`DELETE FROM "${t.name}"`)),
  ]);
}

type SeasonRow = typeof seasons.$inferInsert;
type PersonRow = typeof people.$inferInsert;
type MembershipRow = typeof memberships.$inferInsert;

// A Season is 2026-27 unless the test says otherwise; the name is the id.
export async function addSeason(values: Partial<SeasonRow> = {}) {
  const id = values.id ?? "2026-27";
  await db.insert(seasons).values({ id, name: id, startDate: "2026-09-01", endDate: "2027-06-30", ...values });
  return id;
}

export const addCurrentSeason = (values: Partial<SeasonRow> = {}) => addSeason({ ...values, isCurrent: true });

// A person signs in with <id>@example.org unless the test gives an email (or null for none).
export async function addPerson(values: Partial<PersonRow> & { id: string }) {
  await db.insert(people).values({ firstName: values.id, surname: "Test", email: `${values.id}@example.org`, ...values });
  return values.id;
}

export async function addMembership(personId: string, seasonId: string, values: Partial<MembershipRow> = {}) {
  await db.insert(memberships).values({ id: `m-${personId}-${seasonId}`, personId, seasonId, ...values });
}

// Signs in through the real magic link flow and gives the session cookie. No email gives no cookie.
export async function cookieFor(email: string | null) {
  if (!email) return "";
  const mailbox: string[] = [];
  const auth = createAuth(env, ORIGIN, {
    async send(m) {
      mailbox.push(m.text);
    },
  });
  await auth.api.signInMagicLink({
    headers: new Headers({ origin: ORIGIN }),
    body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
  });
  const res = await auth.handler(new Request(mailbox[0].match(/https?:\/\/\S+/)![0], { headers: { origin: ORIGIN } }));
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

export type Fields = Record<string, string | File | (string | File)[]>;

export function formData(fields: Fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) form.append(key, v);
  return form;
}

type Who = { cookie?: string; email?: string | null };

// A request for a path: signed out, or signed in with a cookie or as the person with this email
// (the seed data gives the role: Admin, Adherent or Visitor). Form fields make it a POST.
async function requestFor(path: string, who: Who = {}, form?: Fields | FormData) {
  const cookie = who.cookie ?? (await cookieFor(who.email ?? null));
  const body = form && (form instanceof FormData ? form : formData(form));
  return new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, body });
}

type RouteCall = Who & { path?: string; params?: Record<string, string> };

// Runs a route loader, or a route action when there are form fields.
// A thrown Response (401, 403, 404, redirect) is returned.
export async function callRoute(route: unknown, call: RouteCall = {}, form?: Fields | FormData): Promise<unknown> {
  const request = await requestFor(call.path ?? "/", call, form);
  try {
    return await (route as (args: never) => unknown)({ request, params: call.params ?? {}, context: {} } as never);
  } catch (e) {
    if (e instanceof Response) return e;
    throw e;
  }
}

export const callLoader = (loader: unknown, call: RouteCall = {}) => callRoute(loader, call);
export const callAction = (action: unknown, form: Fields | FormData, call: RouteCall = {}) => callRoute(action, call, form);
