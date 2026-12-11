import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { memberships, payments } from "../app/db/schema";
import { setPriceFormats } from "../app/payments.server";
import { db, resetDb, addSeason, addCurrentSeason, addPerson, addMembership } from "./harness";

const FIVE = "Early Bird foot à 5";

const formatsOf = async (personId: string, seasonId = "2026-27") => {
  const [m] = await db.select().from(memberships).where(and(eq(memberships.personId, personId), eq(memberships.seasonId, seasonId)));
  return { fiveASide: m.fiveASide, sevenASide: m.sevenASide };
};

const paid = (id: string, personId: string, seasonId: string, priceName: string | null) => ({
  id,
  helloassoId: id,
  seasonId,
  personId,
  amountCents: 3000,
  paidAt: "2026-09-03",
  payerEmail: "",
  payerFirstName: "",
  payerSurname: "",
  priceName,
});

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
  await addSeason({ id: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  await addPerson({ id: "ada", firstName: "Ada", surname: "Lovelace", email: null });
  await addPerson({ id: "grace", firstName: "Grace", surname: "Hopper", email: null });
  await addMembership("ada", "2026-27", { id: "m1" });
  await addMembership("ada", "2025-26");
  await addMembership("grace", "2026-27", { sevenASide: true });
  await db.insert(payments).values([
    paid("p1", "ada", "2026-27", FIVE),
    paid("p2", "ada", "2025-26", FIVE),
    paid("p3", "grace", "2026-27", null),
  ]);
});

it("a save of the ticks sets the Formats of the Season's Memberships from their price", async () => {
  await setPriceFormats(env.DB, "2026-27", [{ name: FIVE, fiveASide: true, sevenASide: false }]);
  expect(await formatsOf("ada")).toEqual({ fiveASide: true, sevenASide: false });
});

it("overwrites an Admin edit of the Formats", async () => {
  await db.update(memberships).set({ sevenASide: true }).where(eq(memberships.id, "m1"));
  await setPriceFormats(env.DB, "2026-27", [{ name: FIVE, fiveASide: true, sevenASide: false }]);
  expect(await formatsOf("ada")).toEqual({ fiveASide: true, sevenASide: false });
});

it("leaves other Seasons and Memberships with no priced Payment unchanged", async () => {
  await setPriceFormats(env.DB, "2026-27", [{ name: FIVE, fiveASide: true, sevenASide: false }]);
  expect(await formatsOf("ada", "2025-26")).toEqual({ fiveASide: false, sevenASide: false });
  expect(await formatsOf("grace")).toEqual({ fiveASide: false, sevenASide: true });
});
