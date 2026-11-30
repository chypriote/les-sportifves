import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, expect, it } from "vitest";
import { memberships, payments, people, seasonPrices, seasons } from "../app/db/schema";
import { setPriceFormats } from "../app/payments.server";

const db = drizzle(env.DB);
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
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, memberships, seasonPrices, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30", isCurrent: false },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace" },
    { id: "grace", firstName: "Grace", surname: "Hopper" },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "ada", seasonId: "2026-27" },
    { id: "m2", personId: "ada", seasonId: "2025-26" },
    { id: "m3", personId: "grace", seasonId: "2026-27", sevenASide: true },
  ]);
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
