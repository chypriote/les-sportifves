import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { changeRequests, memberships, payments, people, seasons, session, sundayTournaments, user, verification } from "../app/db/schema";
import { createHelloAssoClient } from "../app/helloasso.server";
import { playerLevelFromAnswer, regularityFromAnswer } from "../app/memberships";
import { firstLoad, importPayments, linkPayment } from "../app/payments.server";
import { action as personAction, loader as personLoader } from "../app/routes/admin-person";
import { action as meAction, loader as meLoader } from "../app/routes/my-record";
import orders from "./fixtures/helloasso-orders.json";

const ORIGIN = "https://example.test";
const S = "2026-27";
const db = drizzle(env.DB);

const client = () =>
  createHelloAssoClient({ clientId: "id", clientSecret: "secret", organizationSlug: "asso" }, (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "tok" });
    return Response.json({ data: new URL(url).searchParams.get("pageIndex") === "1" ? orders.data : [] });
  }) as typeof fetch);

const membershipOf = async (personId: string) => (await db.select().from(memberships).where(eq(memberships.personId, personId)))[0];

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [changeRequests, payments, sundayTournaments, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values({ id: S, name: S, startDate: "2000-01-01", endDate: "2999-12-31", isCurrent: true, helloassoFormSlug: "adhesion-2026-27" });
  await db.insert(people).values([
    { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" },
    { id: "linus", firstName: "Linus", surname: "Nobody" },
  ]);
});

async function cookieFor(email: string) {
  const mailbox: string[] = [];
  const auth = createAuth(env, ORIGIN, {
    async send(m) {
      mailbox.push(m.text);
    },
  });
  await auth.api.signInMagicLink({ headers: new Headers({ origin: ORIGIN }), body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" } });
  const res = await auth.handler(new Request(mailbox[0].match(/https?:\/\/\S+/)![0], { headers: { origin: ORIGIN } }));
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const args = (path: string, cookie: string, params: Record<string, string>, body?: FormData) =>
  ({ request: new Request(`${ORIGIN}${path}`, { method: body ? "POST" : "GET", headers: { cookie }, body }), params, context: {} }) as never;

describe("answers of the HelloAsso membership form", () => {
  it.each([
    ["1", 1],
    ["5", 5],
    ["3 ", 3],
    ["1 (grand débutant)", 1],
    ["5 - confirmé", 5],
    ["0", null],
    ["6", null],
    ["12", null],
    ["confirmé", null],
    ["", null],
  ])("reads the Player Level of %j as %j", (answer, level) => {
    expect(playerLevelFromAnswer(answer)).toBe(level);
  });

  it.each([
    ["Tout le temps", "always"],
    ["Régulièrement", "often"],
    ["Une fois sur deux", "half"],
    ["De temps en temps", "sometimes"],
    ["Rarement", "rarely"],
    [" regulierement ", "often"],
    ["Jamais", null],
    ["", null],
  ])("reads the Régularité of %j as %j", (answer, regularity) => {
    expect(regularityFromAnswer(answer)).toBe(regularity);
  });
});

describe("import", () => {
  it("copies the Player Level and the Régularité to the Membership of the matched person", async () => {
    await importPayments(env.DB, client(), S);
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: 4, regularity: "half" });
  });

  it("gives a Membership none when the form has no answer", async () => {
    await db.insert(people).values({ id: "grace", firstName: "Grace", surname: "Hopper", payerEmails: ["parent@example.org"] });
    await importPayments(env.DB, client(), S);
    expect(await membershipOf("grace")).toMatchObject({ playerLevel: null, regularity: null });
  });

  it("keeps both answers on a Payment that waits, and copies them when an Admin links it", async () => {
    await importPayments(env.DB, client(), S);
    const [waiting] = await db.select().from(payments).where(eq(payments.helloassoId, "5004"));
    await linkPayment(env.DB, waiting.id, "linus");
    expect(await membershipOf("linus")).toMatchObject({ playerLevel: 1, regularity: "rarely" });
  });

  it("reads both answers from an export file", async () => {
    const file = [
      "Numéro de paiement;Date du paiement;Montant;Prénom payeur;Nom payeur;Email payeur;Niveau de jeu;Régularité le mercredi",
      "5001;2026-09-03;30;Ada;Lovelace;ada@example.org;2;De temps en temps",
    ].join("\n");
    await firstLoad(env.DB, S, file);
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: 2, regularity: "sometimes" });
  });
});

describe("person record", () => {
  beforeEach(async () => {
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: S, playerLevel: 2, regularity: "always" });
  });

  it("lets an Admin see and change the Player Level and the Régularité of a Membership", async () => {
    const cookie = await cookieFor("boss@example.org");
    const before = (await personLoader(args("/admin/people/ada", cookie, { id: "ada" }))) as Awaited<ReturnType<typeof personLoader>>;
    expect(before.memberships[0]).toMatchObject({ playerLevel: 2, regularity: "always" });
    await personAction(args("/admin/people/ada", cookie, { id: "ada" }, form({ intent: "updateMembership", membershipId: "m1", teamPreference: "", endDate: "", playerLevel: "5", regularity: "rarely" })));
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: 5, regularity: "rarely" });
    await personAction(args("/admin/people/ada", cookie, { id: "ada" }, form({ intent: "updateMembership", membershipId: "m1", teamPreference: "", endDate: "", playerLevel: "", regularity: "" })));
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: null, regularity: null });
  });

  it("refuses a Player Level out of 1 to 5 and a Régularité that is not in the list", async () => {
    const cookie = await cookieFor("boss@example.org");
    const send = (fields: Record<string, string>) =>
      personAction(args("/admin/people/ada", cookie, { id: "ada" }, form({ intent: "updateMembership", membershipId: "m1", teamPreference: "", endDate: "", ...fields })));
    expect(await send({ playerLevel: "6", regularity: "" })).toEqual({ error: "playerLevel" });
    expect(await send({ playerLevel: "", regularity: "never" })).toEqual({ error: "regularity" });
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: 2, regularity: "always" });
  });

  it("shows an Adherent their own Player Level and Régularité, and they cannot change them directly", async () => {
    const cookie = await cookieFor("ada@example.org");
    const mine = (await meLoader(args("/me", cookie, {}))) as Awaited<ReturnType<typeof meLoader>>;
    expect(mine).toMatchObject({ playerLevel: 2, regularity: "always" });
    await meAction(args("/me", cookie, {}, form({ body: "Mon niveau est 4", playerLevel: "4", regularity: "rarely" })));
    expect(await membershipOf("ada")).toMatchObject({ playerLevel: 2, regularity: "always" });
    expect(await db.select().from(changeRequests)).toMatchObject([{ personId: "ada", body: "Mon niveau est 4", state: "open" }]);
  });
});
