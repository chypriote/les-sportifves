import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasonPrices, seasons } from "../app/db/schema";
import { createHelloAssoClient, type HelloAssoClient, type HelloAssoPayment } from "../app/helloasso.server";
import { firstLoad, importPayments, linkPayment, listAllPayments, listPrices, paymentsOfPerson, priceFormatsFromForm, setPriceFormats, syncPrices } from "../app/payments.server";
import { getPersonPage, membershipFields, updateMembership } from "../app/people.server";

const db = drizzle(env.DB);

const order = (id: number, email: string, price: string) => ({
  id,
  date: "2026-09-03T10:12:00+02:00",
  payer: { firstName: "P", lastName: String(id), email },
  items: [{ name: price, type: "Membership", amount: 3000, customFields: [] }],
  payments: [{ id: id + 4000, amount: 3000, date: "2026-09-03T10:12:30+02:00", state: "Authorized" }],
});

// Answers shaped like the HelloAsso ones; no request leaves the tests.
function fakeFetch(calls: string[] = []): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "tok" });
    if (url.endsWith("/public")) {
      return Response.json({ tiers: [{ id: 1, label: "Early Bird foot à 5" }, { id: 2, label: " Foot à 5 et à 7 " }, { id: 3, label: "Adhésion simple" }, { id: 4 }] });
    }
    const page = Number(new URL(url).searchParams.get("pageIndex"));
    return Response.json({ data: page === 1 ? [order(1001, "ada@example.org", "Early Bird foot à 5")] : [] });
  }) as typeof fetch;
}

const realClient = (calls?: string[]) => createHelloAssoClient({ clientId: "id", clientSecret: "secret", organizationSlug: "asso" }, fakeFetch(calls));

const payment = (id: string, email: string, priceName: string | null): HelloAssoPayment => ({
  id,
  amountCents: 3000,
  date: "2026-09-03",
  payer: { firstName: "P", lastName: id, email },
  teamPreference: null,
  playerLevel: null,
  regularity: null,
  priceName,
});

const clientWith = (list: HelloAssoPayment[]): HelloAssoClient => ({
  listMembershipPayments: async () => list,
  listEventPayments: async () => [],
  listEventRegistrations: async () => [],
});

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, memberships, seasonPrices, people, seasons]) await db.delete(table);
  await db.insert(seasons).values({
    id: "2026-27",
    name: "2026-27",
    startDate: "2026-09-01",
    endDate: "2027-06-30",
    isCurrent: true,
    helloassoFormSlug: "adhesion-2026-27",
  });
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" },
    { id: "grace", firstName: "Grace", surname: "Hopper", email: "grace@example.org" },
    { id: "linus", firstName: "Linus", surname: "T", email: "linus@example.org" },
  ]);
});

describe("HelloAsso client", () => {
  it("lists the price names of a membership form", async () => {
    const calls: string[] = [];
    expect(await realClient(calls).listMembershipPrices("adhesion-2026-27")).toEqual(["Early Bird foot à 5", "Foot à 5 et à 7", "Adhésion simple"]);
    expect(calls.at(-1)).toBe("https://api.helloasso.com/v5/organizations/asso/forms/Membership/adhesion-2026-27/public");
  });

  it("gives each payment the name of the price that the person chose", async () => {
    const [first] = await realClient().listMembershipPayments("adhesion-2026-27");
    expect(first.priceName).toBe("Early Bird foot à 5");
  });
});

const formatsOf = async (personId: string) => {
  const [m] = await db.select().from(memberships).where(eq(memberships.personId, personId));
  return m && { fiveASide: m.fiveASide, sevenASide: m.sevenASide };
};

const FIVE = "Early Bird foot à 5";
const BOTH = "Foot à 5 et à 7";
const SIMPLE = "Adhésion simple";

describe("prices of a Season form", () => {
  it("are listed from HelloAsso with no Format, and keep their ticks on a second read", async () => {
    expect(await syncPrices(env.DB, realClient(), "2026-27")).toEqual({});
    expect(await listPrices(env.DB, "2026-27")).toEqual([
      { name: SIMPLE, fiveASide: false, sevenASide: false },
      { name: FIVE, fiveASide: false, sevenASide: false },
      { name: BOTH, fiveASide: false, sevenASide: false },
    ]);
    await setPriceFormats(env.DB, "2026-27", [
      { name: FIVE, fiveASide: true, sevenASide: false },
      { name: BOTH, fiveASide: true, sevenASide: true },
      { name: SIMPLE, fiveASide: false, sevenASide: false },
    ]);
    await syncPrices(env.DB, realClient(), "2026-27");
    expect(await listPrices(env.DB, "2026-27")).toEqual([
      { name: SIMPLE, fiveASide: false, sevenASide: false },
      { name: FIVE, fiveASide: true, sevenASide: false },
      { name: BOTH, fiveASide: true, sevenASide: true },
    ]);
  });

  it("need a Season with a form", async () => {
    expect(await syncPrices(env.DB, realClient(), "nope")).toEqual({ error: "season" });
    await db.update(seasons).set({ helloassoFormSlug: null });
    expect(await syncPrices(env.DB, realClient(), "2026-27")).toEqual({ error: "formSlug" });
  });

  it("are read from the ticked boxes of the form", () => {
    const form = new FormData();
    for (const name of [FIVE, BOTH, SIMPLE]) form.append("price", name);
    form.append("five", FIVE);
    form.append("five", BOTH);
    form.append("seven", BOTH);
    expect(priceFormatsFromForm(form)).toEqual([
      { name: FIVE, fiveASide: true, sevenASide: false },
      { name: BOTH, fiveASide: true, sevenASide: true },
      { name: SIMPLE, fiveASide: false, sevenASide: false },
    ]);
  });
});

describe("import", () => {
  const ticks = () =>
    setPriceFormats(env.DB, "2026-27", [
      { name: FIVE, fiveASide: true, sevenASide: false },
      { name: BOTH, fiveASide: true, sevenASide: true },
      { name: SIMPLE, fiveASide: false, sevenASide: false },
    ]);
  const paid = clientWith([
    payment("1", "ada@example.org", FIVE),
    payment("2", "grace@example.org", BOTH),
    payment("3", "linus@example.org", SIMPLE),
    payment("4", "stranger@example.org", BOTH),
  ]);

  it("sets the Membership Formats from the price paid and keeps the price name on the Payment", async () => {
    await ticks();
    await importPayments(env.DB, paid, "2026-27");
    expect(await formatsOf("ada")).toEqual({ fiveASide: true, sevenASide: false });
    expect(await formatsOf("grace")).toEqual({ fiveASide: true, sevenASide: true });
    expect(await formatsOf("linus")).toEqual({ fiveASide: false, sevenASide: false });
    expect((await paymentsOfPerson(env.DB, "ada"))[0].priceName).toBe(FIVE);
    const { payments: rows } = await listAllPayments(env.DB, "2026-27");
    expect(rows.find((p) => p.personId === "grace")?.priceName).toBe(BOTH);
  });

  it("sets the Formats when an Admin links a waiting Payment to a person", async () => {
    await ticks();
    await importPayments(env.DB, paid, "2026-27");
    await db.insert(people).values({ id: "new", firstName: "N", surname: "N" });
    const [waiting] = await db.select().from(payments).where(eq(payments.helloassoId, "4"));
    await linkPayment(env.DB, waiting.id, "new");
    expect(await formatsOf("new")).toEqual({ fiveASide: true, sevenASide: true });
  });

  it("gives no Format for a price with no tick, and lists a price it did not know", async () => {
    await importPayments(env.DB, clientWith([payment("1", "ada@example.org", "Tarif surprise"), payment("2", "grace@example.org", null)]), "2026-27");
    expect(await formatsOf("ada")).toEqual({ fiveASide: false, sevenASide: false });
    expect(await formatsOf("grace")).toEqual({ fiveASide: false, sevenASide: false });
    expect(await listPrices(env.DB, "2026-27")).toEqual([{ name: "Tarif surprise", fiveASide: false, sevenASide: false }]);
  });

  it("reads the price from the Tarif column of an export file", async () => {
    await ticks();
    const csv = ["Numéro de paiement;Date du paiement;Montant;Prénom payeur;Nom payeur;Email payeur;Tarif", `9;2026-09-05;30;Ada;Lovelace;ada@example.org;${BOTH}`].join("\n");
    await firstLoad(env.DB, "2026-27", csv);
    expect(await formatsOf("ada")).toEqual({ fiveASide: true, sevenASide: true });
    expect((await paymentsOfPerson(env.DB, "ada"))[0].priceName).toBe(BOTH);
  });
});

describe("Formats on the person record", () => {
  it("are changed by an Admin, and the Payment keeps the price that was paid", async () => {
    await setPriceFormats(env.DB, "2026-27", [{ name: FIVE, fiveASide: true, sevenASide: false }]);
    await importPayments(env.DB, clientWith([payment("1", "ada@example.org", FIVE)]), "2026-27");
    const before = await db.select().from(payments);
    const page = await getPersonPage(env.DB, "ada");
    expect(page!.memberships[0]).toMatchObject({ fiveASide: true, sevenASide: false });
    const form = new FormData();
    form.append("formats", "seven");
    expect(membershipFields(form)).toMatchObject({ fiveASide: false, sevenASide: true });
    await updateMembership(env.DB, page!.memberships[0].id, { teamPreference: null, endDate: null, fiveASide: false, sevenASide: true });
    expect(await formatsOf("ada")).toEqual({ fiveASide: false, sevenASide: true });
    expect(await db.select().from(payments)).toEqual(before);
  });

  it("stay when an edit does not name them", async () => {
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27", fiveASide: true });
    await updateMembership(env.DB, "m1", { teamPreference: "Reds", endDate: null });
    expect(await formatsOf("ada")).toEqual({ fiveASide: true, sevenASide: false });
  });
});
