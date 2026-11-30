import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasons, sundayTournaments } from "../app/db/schema";
import { groupBySeason } from "../app/payments";
import {
  addManualPayment,
  deletePayment,
  listAllPayments,
  manualPaymentFields,
  paymentsOfPerson,
  proRataFor,
  updateManualPayment,
} from "../app/payments.server";

const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, sundayTournaments, memberships, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    { id: "2024-25", name: "2024-25", startDate: "2024-09-01", endDate: "2025-06-30" },
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" },
    { id: "bob", firstName: "Bob", surname: "Other", email: "bob@example.org" },
  ]);
  await db.insert(sundayTournaments).values({ id: "t1", seasonId: "2026-27", month: "2026-10", date: "2026-10-04" });
  const base = { payerEmail: "x", payerFirstName: "x", payerSurname: "x" };
  await db.insert(payments).values([
    { id: "p1", helloassoId: "h1", seasonId: "2026-27", personId: "ada", amountCents: 5000, paidAt: "2026-09-10", ...base },
    { id: "p2", helloassoId: "h2", seasonId: "2026-27", personId: "ada", amountCents: 800, paidAt: "2026-10-02", tournamentId: "t1", ...base },
    { id: "p3", helloassoId: "h3", seasonId: "2025-26", personId: "ada", amountCents: 4500, paidAt: "2025-09-12", ...base },
    { id: "p4", helloassoId: "h4", seasonId: "2024-25", personId: "ada", amountCents: 4000, paidAt: "2024-09-15", ...base },
    { id: "p5", helloassoId: "h5", seasonId: "2026-27", personId: "bob", amountCents: 9900, paidAt: "2026-09-11", ...base },
  ]);
});

describe("own Payments", () => {
  it("loads only the person's Payments", async () => {
    const rows = await paymentsOfPerson(env.DB, "ada");
    expect(rows.map((r) => r.id).sort()).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("groups by Season: current first, past newest first, totals, newest Payment first", async () => {
    const groups = groupBySeason(await paymentsOfPerson(env.DB, "ada"));
    expect(groups.map((g) => [g.name, g.isCurrent, g.totalCents])).toEqual([
      ["2026-27", true, 5800],
      ["2025-26", false, 4500],
      ["2024-25", false, 4000],
    ]);
    expect(groups[0].payments.map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(groups[0].payments.map((p) => p.tournamentDate !== null)).toEqual([true, false]);
  });

  it("gives nothing to a person with no Payment", async () => {
    expect(groupBySeason(await paymentsOfPerson(env.DB, "nobody"))).toEqual([]);
  });
});

describe("manual Payments", () => {
  const refund = { personId: "ada", seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, type: "Remboursement" };
  const manualOf = async (personId: string) => (await paymentsOfPerson(env.DB, personId)).filter((p) => p.manualType !== null);

  it("reads the form: a negative amount, a date and a free text type", () => {
    const form = new FormData();
    form.set("seasonId", "2026-27");
    form.set("paidAt", "2026-11-02");
    form.set("amount", "-20,50");
    form.set("type", " Remboursement ");
    expect(manualPaymentFields(form)).toEqual({ value: { seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2050, type: "Remboursement" } });
    form.set("type", " ");
    expect(manualPaymentFields(form)).toEqual({ error: "type" });
    form.set("type", "x");
    form.set("amount", "abc");
    expect(manualPaymentFields(form)).toEqual({ error: "amount" });
  });

  it("adds a manual Payment that the person and the Admins see, and creates no Membership", async () => {
    expect(await addManualPayment(env.DB, refund)).toEqual({});
    expect(await manualOf("ada")).toMatchObject([{ seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, manualType: "Remboursement" }]);
    expect(await manualOf("bob")).toEqual([]);
    const all = await listAllPayments(env.DB, "2026-27");
    expect(all.payments.filter((p) => p.manualType !== null)).toMatchObject([{ personId: "ada", manualType: "Remboursement" }]);
    expect(await db.select().from(memberships)).toEqual([]);
  });

  it("marks imported Payments as not manual", async () => {
    expect((await paymentsOfPerson(env.DB, "ada")).map((p) => p.manualType)).toEqual([null, null, null, null]);
  });

  it("refuses an unknown person or Season", async () => {
    expect(await addManualPayment(env.DB, { ...refund, personId: "nobody" })).toEqual({ error: "person" });
    expect(await addManualPayment(env.DB, { ...refund, seasonId: "1999-00" })).toEqual({ error: "season" });
  });

  it("edits a manual Payment, and not an imported one", async () => {
    await addManualPayment(env.DB, refund);
    const [{ id }] = await manualOf("ada");
    const change = { seasonId: "2025-26", paidAt: "2026-05-01", amountCents: 1500, type: "Don" };
    expect(await updateManualPayment(env.DB, id, change)).toEqual({});
    expect(await manualOf("ada")).toMatchObject([{ id, seasonId: "2025-26", paidAt: "2026-05-01", amountCents: 1500, manualType: "Don" }]);
    expect(await updateManualPayment(env.DB, "p1", change)).toEqual({ error: "imported" });
    expect(await updateManualPayment(env.DB, "none", change)).toEqual({ error: "payment" });
  });

  it("deletes a manual Payment, and not an imported one", async () => {
    await addManualPayment(env.DB, refund);
    const [{ id }] = await manualOf("ada");
    expect(await deletePayment(env.DB, id)).toEqual({});
    expect(await manualOf("ada")).toEqual([]);
    expect(await deletePayment(env.DB, "p1")).toEqual({ error: "imported" });
    expect((await paymentsOfPerson(env.DB, "ada")).map((r) => r.id)).toContain("p1");
  });

  it("leaves the pro rata as it was", async () => {
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27", endDate: "2027-01-01" });
    // 5000 x 181 days left / 303 days in the Season.
    expect(await proRataFor(env.DB, "ada")).toEqual({ "2026-27": 2987 });
    await addManualPayment(env.DB, refund);
    expect(await proRataFor(env.DB, "ada")).toEqual({ "2026-27": 2987 });
  });
});
