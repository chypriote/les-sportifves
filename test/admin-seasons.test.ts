import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { payments, seasons } from "../app/db/schema";
import { addManualPayment } from "../app/payments.server";
import { createDraftSeason, listSeasonOverviews, updateSeason } from "../app/seasons.server";
import { db, resetDb, addSeason, addCurrentSeason, addPerson, addMembership } from "./harness";

const LINK = "https://www.helloasso.com/associations/club/evenements/adhesion-2026";

beforeEach(async () => {
  await resetDb();
  await addSeason({ id: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  await addCurrentSeason();
  await addPerson({ id: "ada", firstName: "Ada", surname: "L", email: null });
  await addPerson({ id: "bob", firstName: "Bob", surname: "K", email: null });
  await addMembership("ada", "2026-27");
  await addMembership("bob", "2026-27");
  await addMembership("ada", "2025-26");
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
