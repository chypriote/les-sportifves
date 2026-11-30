import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { licences, memberships, people, seasons, session, teamPlayers, teams, user, verification } from "../app/db/schema";
import { loader } from "../app/routes/captain-licences";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const mailbox: string[] = [];

async function cookieFor(email: string) {
  const auth = createAuth(env, ORIGIN, {
    async send(m) {
      mailbox.push(m.text);
    },
  });
  await auth.api.signInMagicLink({
    headers: new Headers({ origin: ORIGIN }),
    body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
  });
  const url = mailbox.at(-1)!.match(/https?:\/\/\S+/)![0];
  const res = await auth.handler(new Request(url, { headers: { origin: ORIGIN } }));
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function load(email: string | null) {
  const headers: Record<string, string> = email ? { cookie: await cookieFor(email) } : {};
  try {
    return await (loader as (a: never) => unknown)({ request: new Request(`${ORIGIN}/licences`, { headers }), params: {}, context: {} } as never);
  } catch (e) {
    return e as Response;
  }
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [licences, teamPlayers, teams, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  const person = (id: string) => ({ id, firstName: id, surname: "Test", email: `${id}@example.org` });
  await db.insert(people).values(["cap5", "cap7", "plain"].map(person));
  await db.insert(memberships).values(["cap5", "cap7", "plain"].map((id) => ({ id: `m-${id}`, personId: id, seasonId: "2026-27" })));
  await db.insert(teams).values([
    { id: "t5", seasonId: "2026-27", name: "Aigles", format: "five", captainId: "cap5" },
    { id: "t7", seasonId: "2026-27", name: "Condors", format: "seven", captainId: "cap7" },
  ]);
  await db.insert(teamPlayers).values([{ teamId: "t7", personId: "plain" }]);
  await db.insert(licences).values([
    { number: "L2", personId: "plain", firstName: "Zoé", surname: "Zed", state: "Active", validFrom: "2020-01-01", validUntil: "2020-12-31", email: "z@x.org", phone: "0600000000", birthDate: "1990-01-01", city: "Lyon" },
    { number: "L3", personId: "cap5", firstName: "Bob", surname: "Bee", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31" },
    { number: "L1", personId: null, firstName: "Ana", surname: "Abe", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31", email: "a@x.org" },
  ]);
});

describe("Licences for a 7-a-side Captain", () => {
  it("lists the own Team first, then every other Licence with its Team, both sorted A-Z", async () => {
    const data = (await load("cap7@example.org")) as { team: unknown; others: unknown };
    expect(data.team).toEqual({ name: "Condors", players: [{ number: "L2", firstName: "Zoé", surname: "Zed" }] });
    expect(data.others).toEqual([
      { number: "L1", firstName: "Ana", surname: "Abe", team: null },
      { number: "L3", firstName: "Bob", surname: "Bee", team: "Aigles" },
    ]);
  });

  it("is closed to a 5-a-side Captain, an Adherent and a signed-out visitor", async () => {
    expect(((await load("cap5@example.org")) as Response).status).toBe(403);
    expect(((await load("plain@example.org")) as Response).status).toBe(403);
    expect(((await load(null)) as Response).status).toBe(401);
  });
});
