import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasons, teams } from "../app/db/schema";
import { addManualPayment } from "../app/payments.server";
import { createDraftSeason, listSeasonOverviews, updateSeason } from "../app/seasons.server";

const db = drizzle(env.DB);
const LINK = "https://www.helloasso.com/associations/club/evenements/adhesion-2026";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, memberships, teams, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L" },
    { id: "bob", firstName: "Bob", surname: "K" },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "ada", seasonId: "2026-27" },
    { id: "m2", personId: "bob", seasonId: "2026-27" },
    { id: "m3", personId: "ada", seasonId: "2025-26" },
  ]);
  const pay = { amountCents: 3000, payerEmail: "a@x.org", payerFirstName: "A", payerSurname: "L" };
  await db.insert(payments).values([
    { id: "p1", helloassoId: "h1", seasonId: "2026-27", personId: "ada", paidAt: "2026-09-02T10:00:00Z", ...pay },
    { id: "p2", helloassoId: "h2", seasonId: "2026-27", personId: null, paidAt: "2026-09-05T10:00:00Z", ...pay },
  ]);
});

describe("Season overviews", () => {
  it("counts Adherents and Payments per Season, latest Season first", async () => {
    const all = await listSeasonOverviews(env.DB);
    expect(all.map((s) => s.id)).toEqual(["2026-27", "2025-26"]);
    expect(all[0]).toMatchObject({ adherents: 2, payments: 2, toLink: 1, lastPaymentDate: "2026-09-05T10:00:00Z" });
    expect(all[1]).toMatchObject({ adherents: 1, payments: 0, toLink: 0, lastPaymentDate: null });
  });

  it("keeps manual Payments out of the count", async () => {
    await addManualPayment(env.DB, { personId: "ada", seasonId: "2026-27", paidAt: "2026-12-01", amountCents: -1000, type: "Remboursement" });
    const all = await listSeasonOverviews(env.DB);
    expect(all[0]).toMatchObject({ payments: 2, lastPaymentDate: "2026-09-05T10:00:00Z" });
  });

  it("shows the Draft Season next to the others", async () => {
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    const all = await listSeasonOverviews(env.DB);
    expect(all.filter((s) => s.isDraft).map((s) => s.id)).toEqual(["2027-28"]);
  });
});

describe("editing a Season", () => {
  it("saves the dates and the membership form link, and an empty link removes the form", async () => {
    expect(await updateSeason(env.DB, "2026-27", { startDate: "2026-09-02", endDate: "2027-07-01", formLink: LINK })).toEqual({});
    const [row] = await db.select().from(seasons).where(eq(seasons.id, "2026-27"));
    expect(row).toMatchObject({ startDate: "2026-09-02", endDate: "2027-07-01", helloassoFormSlug: "adhesion-2026" });
    await updateSeason(env.DB, "2026-27", { startDate: "2026-09-02", endDate: "2027-07-01", formLink: "" });
    const [cleared] = await db.select().from(seasons).where(eq(seasons.id, "2026-27"));
    expect(cleared!.helloassoFormSlug).toBeNull();
  });

  it("refuses bad dates, a link that is not a HelloAsso form and an unknown Season", async () => {
    const ok = { startDate: "2026-09-01", endDate: "2027-06-30", formLink: "" };
    expect(await updateSeason(env.DB, "2026-27", { ...ok, endDate: "2026-09-01" })).toEqual({ error: "seasonDates" });
    expect(await updateSeason(env.DB, "2026-27", { ...ok, formLink: "https://example.org/x" })).toEqual({ error: "formLink" });
    expect(await updateSeason(env.DB, "nope", ok)).toEqual({ error: "season" });
  });
});
