import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { payments } from "../app/db/schema";
import type { HelloAssoClient, HelloAssoPayment } from "../app/helloasso.server";
import { importPayments, listAllPayments, paymentsOfPerson, proRataFor } from "../app/payments.server";
import { addCurrentSeason, addMembership, addPerson, db, resetDb } from "./harness";

const FIVE = "Early Bird foot à 5";

// What the Drive load writes: no HelloAsso number.
const unconfirmed = {
  id: "u1",
  helloassoId: "unconfirmed:u1",
  seasonId: "2026-27",
  personId: "ada",
  amountCents: 3000,
  paidAt: "2026-08-20",
  payerEmail: "",
  payerFirstName: "",
  payerSurname: "",
  priceName: FIVE,
  unconfirmed: true,
};

const fromHelloAsso = (values: Partial<HelloAssoPayment> = {}): HelloAssoPayment => ({
  id: "5001",
  amountCents: 3000,
  date: "2026-09-03",
  payer: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.org" },
  teamPreference: null,
  playerLevel: null,
  regularity: null,
  priceName: FIVE,
  ...values,
});

const clientWith = (list: HelloAssoPayment[]): HelloAssoClient => ({
  listMembershipPayments: async () => list,
  listEventPayments: async () => [],
  listEventRegistrations: async () => [],
});

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason({ helloassoFormSlug: "adhesion-2026-27" });
  await addPerson({ id: "ada" });
  await db.insert(payments).values(unconfirmed);
});

describe("HelloAsso import and an Unconfirmed Payment", () => {
  it("completes the Unconfirmed Payment of the same person, Season, price name and amount", async () => {
    await importPayments(env.DB, clientWith([fromHelloAsso()]), "2026-27");
    expect(await db.select().from(payments)).toMatchObject([{ id: "u1", helloassoId: "5001", unconfirmed: false, amountCents: 3000, priceName: FIVE }]);
  });

  it("changes nothing on a second run", async () => {
    await importPayments(env.DB, clientWith([fromHelloAsso()]), "2026-27");
    const after = await db.select().from(payments);
    expect(await importPayments(env.DB, clientWith([fromHelloAsso()]), "2026-27")).toEqual({ created: 0, pending: 0, skipped: 1 });
    expect(await db.select().from(payments)).toEqual(after);
  });

  it.each([
    ["amount", { amountCents: 2500 }],
    ["price name", { priceName: "Adhésion simple" }],
  ])("adds a new Payment for a different %s and leaves the Unconfirmed Payment unconfirmed", async (_, values) => {
    await importPayments(env.DB, clientWith([fromHelloAsso(values)]), "2026-27");
    const all = await db.select().from(payments);
    expect(all).toHaveLength(2);
    expect(all.find((p) => p.id === "u1")).toMatchObject({ helloassoId: "unconfirmed:u1", unconfirmed: true });
    expect(all.find((p) => p.helloassoId === "5001")).toMatchObject({ personId: "ada", unconfirmed: false });
  });
});

describe("an Unconfirmed Payment counts as the Membership Fee Payment", () => {
  it("is the Membership Fee of the pro rata", async () => {
    await addMembership("ada", "2026-27", { endDate: "2027-01-01" });
    // 3000 x 181 days left / 303 days in the Season.
    expect(await proRataFor(env.DB, "ada")).toEqual({ "2026-27": 1792 });
  });

  it("is marked unconfirmed in the Admin Payments list and on the person record", async () => {
    expect((await listAllPayments(env.DB, "2026-27")).payments).toMatchObject([{ id: "u1", unconfirmed: true }]);
    expect(await paymentsOfPerson(env.DB, "ada")).toMatchObject([{ id: "u1", unconfirmed: true }]);
  });
});
