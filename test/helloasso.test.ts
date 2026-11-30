import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasons, sundayTournaments } from "../app/db/schema";
import { createHelloAssoClient, helloAssoClientFromEnv, type HelloAssoClient } from "../app/helloasso.server";
import { proRataCents } from "../app/payments";
import {
  createPersonFromPayment,
  firstLoad,
  importPayments,
  linkPayment,
  paymentsOfPerson,
  proRataFor,
  listAllPayments,
  setFormSlug,
  suggestPerson,
  updatePayment,
} from "../app/payments.server";
import { loader as adminLoader, action as adminAction } from "../app/routes/admin-payments";
import { action as seasonsAction } from "../app/routes/admin-seasons";
import { loader as paymentsLoader } from "../app/routes/payments";
import orders from "./fixtures/helloasso-orders.json";

const db = drizzle(env.DB);

// Answers like the recorded ones; no request ever leaves the tests.
function recordedFetch(calls: string[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? "GET"} ${url}`);
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "tok", expires_in: 1799 });
    const page = Number(new URL(url).searchParams.get("pageIndex"));
    return Response.json({ data: page === 1 ? orders.data : [] });
  }) as typeof fetch;
}

const fakeClient = (): HelloAssoClient =>
  createHelloAssoClient({ clientId: "id", clientSecret: "secret", organizationSlug: "asso" }, recordedFetch());

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [payments, sundayTournaments, memberships, people, seasons]) await db.delete(table);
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
    { id: "grace", firstName: "Grace", surname: "Hopper", email: "grace@example.org", payerEmails: ["parent@example.org"] },
  ]);
});

describe("HelloAsso client on recorded answers", () => {
  it("signs in, reads every page of orders of the form, and keeps Authorized payments only", async () => {
    const calls: string[] = [];
    const client = createHelloAssoClient({ clientId: "id", clientSecret: "secret", organizationSlug: "asso" }, recordedFetch(calls));
    const list = await client.listMembershipPayments("adhesion-2026-27");
    expect(list.map((p) => p.id)).toEqual(["5001", "5002", "5004"]);
    expect(list[0]).toEqual({
      id: "5001",
      amountCents: 3000,
      date: "2026-09-03",
      payer: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.org" },
      teamPreference: "Les Rouges, avec Grace",
      priceName: "Adhésion",
      playerLevel: 4,
      regularity: "half",
    });
    expect(list[1].teamPreference).toBeNull();
    expect(list[2].teamPreference).toBe("Peu importe");
    expect(calls[0]).toBe("POST https://api.helloasso.com/oauth2/token");
    expect(calls[1]).toContain("/v5/organizations/asso/forms/Membership/adhesion-2026-27/orders?withDetails=true");
  });

  it("has no client without a key", () => {
    expect(helloAssoClientFromEnv({ ...env, HELLOASSO_CLIENT_ID: undefined })).toBeNull();
  });
});

describe("import", () => {
  it("creates one Payment per HelloAsso payment and the Membership of the matched person, with the Team Preference", async () => {
    const result = await importPayments(env.DB, fakeClient(), "2026-27");
    expect(result).toEqual({ created: 3, pending: 1, skipped: 0 });
    const all = await db.select().from(payments);
    expect(all).toHaveLength(3);
    expect(all.find((p) => p.helloassoId === "5001")).toMatchObject({ personId: "ada", amountCents: 3000 });
    // matched through the payer email of Grace
    expect(all.find((p) => p.helloassoId === "5002")?.personId).toBe("grace");
    expect(all.find((p) => p.helloassoId === "5004")?.personId).toBeNull();
    const ms = await db.select().from(memberships);
    expect(ms.map((m) => [m.personId, m.teamPreference]).sort()).toEqual([
      ["ada", "Les Rouges, avec Grace"],
      ["grace", null],
    ]);
  });

  it("creates nothing twice on a second import", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    const again = await importPayments(env.DB, fakeClient(), "2026-27");
    expect(again).toEqual({ created: 0, pending: 0, skipped: 3 });
    expect(await db.select().from(payments)).toHaveLength(3);
    expect(await db.select().from(memberships)).toHaveLength(2);
  });

  it("leaves a row with an email of two people waiting", async () => {
    await db.update(people).set({ payerEmails: ["stranger@example.org"] }).where(eq(people.id, "ada"));
    await db.update(people).set({ payerEmails: ["stranger@example.org"] }).where(eq(people.id, "grace"));
    await importPayments(env.DB, fakeClient(), "2026-27");
    expect((await db.select().from(payments).where(eq(payments.helloassoId, "5004")))[0].personId).toBeNull();
  });

  it("needs a Season with a form", async () => {
    await setFormSlug(env.DB, "2026-27", "");
    expect(await importPayments(env.DB, fakeClient(), "2026-27")).toEqual({ error: "formSlug" });
    expect(await importPayments(env.DB, fakeClient(), "nope")).toEqual({ error: "season" });
  });
});

describe("form of a Season", () => {
  it("is set, cleared and checked", async () => {
    expect(await setFormSlug(env.DB, "2026-27", " Autre-Form ")).toEqual({});
    expect((await db.select().from(seasons))[0].helloassoFormSlug).toBe("autre-form");
    expect(await setFormSlug(env.DB, "2026-27", "bad slug!")).toEqual({ error: "formSlug" });
    expect(await setFormSlug(env.DB, "nope", "x")).toEqual({ error: "season" });
  });
});

describe("rows waiting for an Admin", () => {
  const waiting = async () => (await db.select().from(payments).where(eq(payments.helloassoId, "5004")))[0];

  it("link to a person, who gets the Membership with the Team Preference", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    const row = await waiting();
    await db.delete(memberships).where(eq(memberships.personId, "grace"));
    expect(await linkPayment(env.DB, row.id, "grace")).toEqual({});
    expect((await waiting()).personId).toBe("grace");
    expect((await db.select().from(memberships).where(eq(memberships.personId, "grace")))[0].teamPreference).toBe("Peu importe");
    expect(await linkPayment(env.DB, row.id, "ada")).toEqual({ error: "alreadyLinked" });
  });

  it("make a new person from the payer, with their Membership", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    const row = await waiting();
    expect(await createPersonFromPayment(env.DB, row.id)).toEqual({});
    const [person] = await db.select().from(people).where(eq(people.email, "stranger@example.org"));
    expect(person).toMatchObject({ firstName: "Linus", surname: "Nobody" });
    expect((await waiting()).personId).toBe(person.id);
    expect(await db.select().from(memberships).where(eq(memberships.personId, person.id))).toHaveLength(1);
  });
});

describe("Payments seen", () => {
  it("are edited by an Admin and listed to their owner only, for the current Season", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    const mine = await paymentsOfPerson(env.DB, "ada");
    expect(mine.map((p) => p.amountCents)).toEqual([3000]);
    expect(await updatePayment(env.DB, mine[0].id, { amountCents: 2500, paidAt: "2026-09-04" })).toEqual({});
    expect((await paymentsOfPerson(env.DB, "ada"))[0]).toMatchObject({ amountCents: 2500, paidAt: "2026-09-04" });
    expect(await paymentsOfPerson(env.DB, "nobody")).toEqual([]);
  });
});

describe("Payments of past Seasons", () => {
  it("are listed to their owner with the current ones", async () => {
    await db.insert(seasons).values({ id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30", isCurrent: false });
    await db.insert(payments).values({ id: "old", helloassoId: "old", seasonId: "2025-26", personId: "ada", amountCents: 2000, paidAt: "2025-09-10", payerEmail: "ada@example.org", payerFirstName: "Ada", payerSurname: "Lovelace" });
    await importPayments(env.DB, fakeClient(), "2026-27");
    const mine = await paymentsOfPerson(env.DB, "ada");
    expect(mine.map((p) => p.seasonName).sort()).toEqual(["2025-26", "2026-27"]);
  });
});

describe("pro rata", () => {
  const season = { startDate: "2026-09-01", endDate: "2027-06-30" }; // 303 days

  it("is the fee times the days left over the days in the Season", () => {
    expect(proRataCents(season, "2026-09-01", 3030)).toBe(3030);
    expect(proRataCents(season, "2027-06-30", 3030)).toBe(10);
    expect(proRataCents({ startDate: "2026-01-01", endDate: "2026-01-10" }, "2026-01-06", 1000)).toBe(500);
  });

  it("shows on an ended Membership with a Payment, and not otherwise", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    expect(await proRataFor(env.DB, "ada")).toEqual({});
    await db.update(memberships).set({ endDate: "2027-01-01" }).where(eq(memberships.personId, "ada"));
    await db.update(memberships).set({ endDate: "2027-01-01" }).where(eq(memberships.personId, "grace"));
    await db.delete(payments).where(eq(payments.personId, "grace"));
    const result = await proRataFor(env.DB, "ada");
    expect(result["2026-27"]).toBe(proRataCents(season, "2027-01-01", 3000));
    expect(await proRataFor(env.DB, "grace")).toEqual({});
  });
});

describe("pages", () => {
  it("send a signed-out person to sign-in", async () => {
    const run = async (fn: (a: never) => unknown, request: unknown) => {
      try {
        return await fn({ request, params: {}, context: {} } as never);
      } catch (e) {
        return e as Response;
      }
    };
    const get = new Request("https://example.test/payments");
    expect(((await run(paymentsLoader, get)) as Response).status).toBe(401);
    expect(((await run(adminLoader, get)) as Response).status).toBe(401);
    const post = new Request("https://example.test/admin/seasons", { method: "POST", body: new FormData() });
    expect(((await run(adminAction, post.clone())) as Response).status).toBe(401);
    expect(((await run(seasonsAction, post.clone())) as Response).status).toBe(401);
  });
});

describe("first load from an export file", () => {
  const header = "Numéro de paiement;Date du paiement;Montant;Prénom payeur;Nom payeur;Email payeur;Préférence d'équipe";
  const file = [
    "﻿" + header,
    '5001;03/09/2026;30,00;Ada;Lovelace;Ada@Example.org;"Les Rouges; avec Grace"',
    "5002;2026-09-05;30;Marie;Parent;parent@example.org;",
    "5004;2026-09-06;30,00;Linus;Nobody;stranger@example.org;",
    "5005;pas une date;30;X;Y;x@example.org;",
    "5006;2026-09-07;abc;X;Y;x@example.org;",
  ].join("\r\n");

  it("matches like the import, leaves unmatched rows waiting and reports bad rows without stopping", async () => {
    const result = await firstLoad(env.DB, "2026-27", file);
    expect(result).toEqual({
      created: 3,
      pending: 1,
      skipped: 0,
      failed: [
        { line: 5, reason: "date" },
        { line: 6, reason: "amount" },
      ],
    });
    const all = await db.select().from(payments);
    expect(all.find((p) => p.helloassoId === "5001")).toMatchObject({ personId: "ada", amountCents: 3000, paidAt: "2026-09-03", teamPreference: "Les Rouges; avec Grace" });
    expect(all.find((p) => p.helloassoId === "5002")?.personId).toBe("grace");
    expect(all.find((p) => p.helloassoId === "5004")?.personId).toBeNull();
    expect(await db.select().from(memberships)).toHaveLength(2);
  });

  it("creates nothing twice, also after the HelloAsso import", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    const result = await firstLoad(env.DB, "2026-27", file);
    expect(result).toMatchObject({ created: 0, skipped: 3 });
    await firstLoad(env.DB, "2026-27", file);
    expect(await db.select().from(payments)).toHaveLength(3);
    expect(await db.select().from(memberships)).toHaveLength(2);
  });

  it("loads a past Season and refuses an unknown one", async () => {
    await db.insert(seasons).values({ id: "2024-25", name: "2024-25", startDate: "2024-09-01", endDate: "2025-06-30" });
    await firstLoad(env.DB, "2024-25", file);
    expect((await db.select().from(memberships).where(eq(memberships.seasonId, "2024-25"))).length).toBe(2);
    expect(await firstLoad(env.DB, "nope", file)).toEqual({ error: "season" });
  });

  it("reports every row when a column is missing", async () => {
    expect(await firstLoad(env.DB, "2026-27", "Foo;Bar\n1;2")).toMatchObject({ created: 0, failed: [{ line: 2 }] });
  });
});

describe("Admin Payments page data", () => {
  it("lists the Payments of one Season, with a suggestion for a waiting one", async () => {
    await db.insert(seasons).values({ id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
    await db.insert(payments).values({ id: "old", helloassoId: "old", seasonId: "2025-26", personId: "ada", amountCents: 2000, paidAt: "2025-09-10", payerEmail: "ada@example.org", payerFirstName: "Ada", payerSurname: "Lovelace" });
    await importPayments(env.DB, fakeClient(), "2026-27");
    await db.insert(payments).values({ id: "same-name", helloassoId: "same-name", seasonId: "2026-27", amountCents: 3000, paidAt: "2026-09-08", payerEmail: "other@example.org", payerFirstName: "grace", payerSurname: "HOPPER" });
    const { payments: rows } = await listAllPayments(env.DB, "2026-27");
    expect(rows.map((p) => p.id)).not.toContain("old");
    expect(rows[0].id).toBe("same-name");
    expect(rows[0].suggestedPersonId).toBe("grace");
    expect(rows.find((p) => p.payerEmail === "stranger@example.org")?.suggestedPersonId).toBeNull();
    expect(rows.find((p) => p.personId === "ada")?.suggestedPersonId).toBeNull();
  });

  it("suggests a person by e-mail before name", () => {
    const everyone = [
      { id: "a", firstName: "Ada", surname: "Lovelace", email: "ada@example.org", payerEmails: [] },
      { id: "b", firstName: "Bob", surname: "Smith", email: null, payerEmails: ["Parent@Example.org"] },
    ];
    expect(suggestPerson({ payerEmail: "parent@example.org", payerFirstName: "Ada", payerSurname: "Lovelace" }, everyone)).toBe("b");
    expect(suggestPerson({ payerEmail: "", payerFirstName: "x", payerSurname: "y" }, everyone)).toBeNull();
  });

  it("edits the person, the type and the Tournament of a Payment", async () => {
    await importPayments(env.DB, fakeClient(), "2026-27");
    await db.insert(sundayTournaments).values({ id: "t1", seasonId: "2026-27", month: "2026-10", date: "2026-10-04" });
    const [row] = await paymentsOfPerson(env.DB, "ada");
    const edit = { amountCents: row.amountCents, paidAt: row.paidAt };
    expect(await updatePayment(env.DB, row.id, { ...edit, personId: "grace", tournamentId: "t1" })).toEqual({});
    expect(await paymentsOfPerson(env.DB, "grace")).toContainEqual(expect.objectContaining({ id: row.id, tournamentDate: "2026-10-04" }));
    expect(await updatePayment(env.DB, row.id, { ...edit, tournamentId: null })).toEqual({});
    expect((await paymentsOfPerson(env.DB, "grace")).find((p) => p.id === row.id)?.tournamentDate).toBeNull();
    expect(await updatePayment(env.DB, row.id, { ...edit, personId: "nobody" })).toEqual({ error: "person" });
    expect(await updatePayment(env.DB, row.id, { ...edit, tournamentId: "nope" })).toEqual({ error: "tournament" });
  });
});
