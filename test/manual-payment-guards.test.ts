import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasons, sundayTournaments } from "../app/db/schema";
import { addManualPayment, deletePayment, paymentsOfPerson, updateManualPayment, updatePayment } from "../app/payments.server";

const db = drizzle(env.DB);
const refund = { personId: "ada", seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, type: "Remboursement" };
const stored = { seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, manualType: "Remboursement" };
const manualOf = async (personId: string) => (await paymentsOfPerson(env.DB, personId)).filter((p) => p.manualType !== null);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, sundayTournaments, memberships, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" },
    { id: "bob", firstName: "Bob", surname: "Other", email: "bob@example.org" },
  ]);
  await addManualPayment(env.DB, refund);
});

describe("manual Payments, guards", () => {
  it("refuses to save a manual Payment as an imported one", async () => {
    const [{ id }] = await manualOf("ada");
    expect(await updatePayment(env.DB, id, { amountCents: 100, paidAt: "2026-12-01", personId: "bob", tournamentId: null })).toEqual({ error: "manual" });
    expect(await manualOf("ada")).toMatchObject([{ id, ...stored }]);
    expect(await manualOf("bob")).toEqual([]);
  });

  it("does not edit a manual Payment from the record of another person", async () => {
    const [{ id }] = await manualOf("ada");
    const change = { seasonId: "2025-26", paidAt: "2026-05-01", amountCents: 1500, type: "Don" };
    expect(await updateManualPayment(env.DB, id, change, "bob")).toEqual({ error: "payment" });
    expect(await manualOf("ada")).toMatchObject([{ id, ...stored }]);
    expect(await updateManualPayment(env.DB, id, change, "ada")).toEqual({});
    expect(await manualOf("ada")).toMatchObject([{ id, seasonId: "2025-26", amountCents: 1500, manualType: "Don" }]);
  });

  it("does not delete a manual Payment from the record of another person", async () => {
    const [{ id }] = await manualOf("ada");
    expect(await deletePayment(env.DB, id, "bob")).toEqual({ error: "payment" });
    expect(await manualOf("ada")).toMatchObject([{ id }]);
    expect(await deletePayment(env.DB, id, "ada")).toEqual({});
    expect(await manualOf("ada")).toEqual([]);
  });
});
