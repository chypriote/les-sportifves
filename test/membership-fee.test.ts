import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments } from "../app/db/schema";
import type { HelloAssoClient, HelloAssoPayment } from "../app/helloasso.server";
import { importPayments, linkPayment, setPriceFormats } from "../app/payments.server";
import { addCurrentSeason, addMembership, addPerson, db, resetDb } from "./harness";

const FIVE = "Early Bird foot à 5";

const payment = (id: string, email: string): HelloAssoPayment => ({
  id,
  amountCents: 3000,
  date: "2026-09-03",
  payer: { firstName: "P", lastName: id, email },
  teamPreference: "Lions",
  playerLevel: 4,
  regularity: "often",
  priceName: FIVE,
});

const clientWith = (list: HelloAssoPayment[]): HelloAssoClient => ({
  listMembershipPayments: async () => list,
  listEventPayments: async () => [],
  listEventRegistrations: async () => [],
});

const membershipOf = async (personId: string) => {
  const [m] = await db.select().from(memberships).where(eq(memberships.personId, personId));
  return { ...m, id: null, personId: null };
};

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason({ helloassoFormSlug: "adhesion-2026-27" });
  await addPerson({ id: "ada" });
  await addPerson({ id: "grace" });
  await setPriceFormats(env.DB, "2026-27", [{ name: FIVE, fiveASide: true, sevenASide: false }]);
});

describe("a Membership Fee Payment sets the Membership", () => {
  it("leaves the Membership that a person already has unchanged at import", async () => {
    await addMembership("ada", "2026-27", { sevenASide: true, teamPreference: "Tigers" });
    const before = await membershipOf("ada");
    expect(await importPayments(env.DB, clientWith([payment("1", "ada@example.org")]), "2026-27")).toEqual({ created: 1, pending: 0, skipped: 0 });
    expect(await membershipOf("ada")).toEqual(before);
  });

  it("leaves the Membership that a person already has unchanged at link", async () => {
    await addMembership("grace", "2026-27", { sevenASide: true, teamPreference: "Tigers" });
    const before = await membershipOf("grace");
    await importPayments(env.DB, clientWith([payment("1", "unknown@example.org")]), "2026-27");
    const [waiting] = await db.select().from(payments);
    expect(await linkPayment(env.DB, waiting.id, "grace")).toEqual({});
    expect(await membershipOf("grace")).toEqual(before);
  });

  it("gives the same Membership at link as at import", async () => {
    await importPayments(env.DB, clientWith([payment("1", "ada@example.org"), payment("2", "unknown@example.org")]), "2026-27");
    const [waiting] = await db.select().from(payments).where(eq(payments.helloassoId, "2"));
    await linkPayment(env.DB, waiting.id, "grace");
    expect(await membershipOf("grace")).toEqual(await membershipOf("ada"));
    expect(await membershipOf("ada")).toMatchObject({ fiveASide: true, sevenASide: false, teamPreference: "Lions", playerLevel: 4, regularity: "often" });
  });
});
