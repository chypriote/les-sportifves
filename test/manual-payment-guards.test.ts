import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { addManualPayment, deletePayment, paymentsOfPerson, updateManualPayment, updatePayment } from "../app/payments.server";
import { resetDb, addSeason, addCurrentSeason, addPerson } from "./harness";

const refund = { personId: "ada", seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, type: "Remboursement" };
const stored = { seasonId: "2026-27", paidAt: "2026-11-02", amountCents: -2000, manualType: "Remboursement" };
const manualOf = async (personId: string) => (await paymentsOfPerson(env.DB, personId)).filter((p) => p.manualType !== null);

beforeEach(async () => {
  await resetDb();
  await addSeason({ id: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  await addCurrentSeason();
  await addPerson({ id: "ada", firstName: "Ada", surname: "Lovelace" });
  await addPerson({ id: "bob", firstName: "Bob", surname: "Other" });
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
