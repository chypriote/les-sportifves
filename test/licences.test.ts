import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { licences, memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { differences, frDate, isValidLicence, parseCsv, parseLicenceCsv } from "../app/licences";
import { getLicencesPage, importLicences, licenceDifferences, linkLicence, listOwnLicences, parseLicenceForm, saveLicence, skipLicence } from "../app/licences.server";
import { loader as adminLoader } from "../app/routes/admin-licences";
import { loader as recordLoader } from "../app/routes/my-record";
import sample from "./fixtures/licences.csv?raw";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

describe("FSGT CSV format", () => {
  it("reads quoted values, doubled quotes, line breaks inside a value and a BOM", () => {
    expect(parseCsv('﻿"a","b ""c""","d\ne"\r\n"1","","3"\r\n')).toEqual([
      ["a", 'b "c"', "d\ne"],
      ["1", "", "3"],
    ]);
  });

  it("converts dd/mm/yyyy and refuses dates that do not exist", () => {
    expect(frDate("10/12/1990")).toBe("1990-12-10");
    expect(frDate("31/02/2026")).toBeNull();
    expect(frDate("1990-12-10")).toBeNull();
  });

  it("keeps the documented columns and drops the others", () => {
    const parsed = parseLicenceCsv(sample);
    if ("error" in parsed) throw new Error("unexpected");
    expect(parsed.rows.map((r) => r.number)).toEqual(["L100", "L101", "L102", "L103", "L104"]);
    expect(parsed.rows[0]).toEqual({
      number: "L100",
      surname: "Lovelace",
      firstName: "Ada",
      sex: "F",
      birthDate: "1990-12-10",
      state: "Active",
      issuedOn: "2026-09-01",
      validFrom: "2026-09-01",
      validUntil: "2027-08-31",
      email: "ada.licence@example.org",
      phone: "0611223344",
      address: '1 rue "Haute"\nBâtiment B',
      postalCode: "75011",
      city: "Paris",
    });
    expect(JSON.stringify(parsed.rows)).not.toContain("FSGT 75");
    expect(parsed.errors).toEqual([
      { line: 7, error: "licenceNumber" },
      { line: 8, error: "licenceDate" },
    ]);
  });

  it("refuses a file without the Licence headers", () => {
    expect(parseLicenceCsv('"a","b"\r\n"1","2"')).toEqual({ error: "licenceFile" });
    expect(parseLicenceCsv("")).toEqual({ error: "licenceFile" });
  });

  it("calls a Licence valid when Active and today is within its dates", () => {
    const l = { state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31" };
    expect(isValidLicence(l, "2026-09-01")).toBe(true);
    expect(isValidLicence(l, "2027-08-31")).toBe(true);
    expect(isValidLicence(l, "2026-08-31")).toBe(false);
    expect(isValidLicence(l, "2027-09-01")).toBe(false);
    expect(isValidLicence({ ...l, state: "Expirée" }, "2027-01-01")).toBe(false);
  });
});

describe("Licences", () => {
  const mailbox: string[] = [];
  async function cookieFor(email: string) {
    const auth = createAuth(env, ORIGIN, {
      async send(m) {
        mailbox.push(m.text);
      },
    });
    await auth.api.signInMagicLink({
      headers: new Headers({ origin: ORIGIN }),
      body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
    });
    const url = mailbox.at(-1)!.match(/https?:\/\/\S+/)![0];
    const res = await auth.handler(new Request(url, { headers: { origin: ORIGIN } }));
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const call = async (loader: unknown, path: string, cookie: string) => {
    try {
      return await (loader as (a: never) => unknown)({ request: new Request(ORIGIN + path, { headers: { cookie } }), params: {}, context: {} } as never);
    } catch (e) {
      return e as Response;
    }
  };
  const row = async (number: string) => (await db.select().from(licences).where(eq(licences.number, number)))[0];

  beforeEach(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    for (const table of [licences, memberships, people, seasons, session, verification, user]) await db.delete(table);
    await db.insert(seasons).values({ id: "s1", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
    await db.insert(people).values([
      { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org", phone: "06 99", birthDate: "1990-12-10" },
      { id: "zoe", firstName: "zoe", surname: "ELUARD", birthDate: "1992-05-03" },
      { id: "old", firstName: "Old", surname: "Timer", birthDate: "1980-01-01" },
      { id: "l1", firstName: "Ada", surname: "Lamarr", birthDate: "1914-11-09" },
      { id: "l2", firstName: "Ada", surname: "Lamarr", birthDate: "1914-11-09" },
      { id: "boss", firstName: "Boss", surname: "Bureau", email: "boss@example.org", isAdmin: true },
    ]);
    await db.insert(memberships).values([
      { id: "m1", personId: "ada", seasonId: "s1" },
      { id: "m2", personId: "zoe", seasonId: "s1" },
      { id: "m3", personId: "l1", seasonId: "s1" },
    ]);
  });

  it("imports one Licence per number and matches by names and birth date, never creating a person", async () => {
    const before = await db.select().from(people);
    const out = await importLicences(env.DB, sample);
    expect(out).toEqual({ imported: 5, linked: 3, waiting: 2, errors: [{ line: 7, error: "licenceNumber" }, { line: 8, error: "licenceDate" }] });
    expect((await row("L100")).personId).toBe("ada");
    expect((await row("L101")).personId).toBe("zoe");
    expect((await row("L102")).personId).toBe("old");
    expect((await row("L103")).personId).toBeNull();
    expect((await row("L104")).personId).toBeNull();
    expect(await db.select().from(people)).toEqual(before);
  });

  it("overwrites the Licence with the same number and keeps no history", async () => {
    await importLicences(env.DB, sample);
    const renewed = sample.replace('"31/08/2027","ada.licence@example.org"', '"31/08/2028","new@example.org"');
    await importLicences(env.DB, renewed);
    expect(await db.select().from(licences)).toHaveLength(5);
    expect(await row("L100")).toMatchObject({ validUntil: "2028-08-31", email: "new@example.org", personId: "ada" });
  });

  it("matches by licence number first, so a linked Licence stays with its person when the names change", async () => {
    await importLicences(env.DB, sample);
    expect(await linkLicence(env.DB, "L103", "l2")).toEqual({});
    await importLicences(env.DB, sample.replace('"Nobody","Nora"', '"Renamed","Nora"').replace('"Lovelace","Ada"', '"Byron","Ada"'));
    expect(await row("L103")).toMatchObject({ personId: "l2", surname: "Renamed" });
    expect((await row("L100")).personId).toBe("ada");
  });

  it("lets an Admin link or skip a row that waits, and a skipped row stays out of the way", async () => {
    await importLicences(env.DB, sample);
    expect(await linkLicence(env.DB, "L104", "nobody")).toEqual({ error: "licencePerson" });
    expect(await linkLicence(env.DB, "L104", "l2")).toEqual({});
    await skipLicence(env.DB, "L103");
    await importLicences(env.DB, sample);
    expect(await row("L104")).toMatchObject({ personId: "l2", skipped: false });
    expect(await row("L103")).toMatchObject({ personId: null, skipped: true });
  });

  it("never changes the person record from the contact data", async () => {
    const before = await db.select().from(people).where(eq(people.id, "ada"));
    await importLicences(env.DB, sample);
    expect(await db.select().from(people).where(eq(people.id, "ada"))).toEqual(before);
  });

  it("lets an Admin add and edit a Licence by hand", async () => {
    const form = (extra: Record<string, string> = {}) => {
      const f = new FormData();
      const fields = { number: "M1", personId: "old", firstName: "Old", surname: "Timer", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31", ...extra };
      for (const [k, v] of Object.entries(fields)) f.set(k, v);
      return f;
    };
    const parsed = parseLicenceForm(form());
    if (parsed.error) throw new Error(parsed.error);
    expect(await saveLicence(env.DB, parsed.value, "add")).toEqual({});
    expect(await saveLicence(env.DB, parsed.value, "add")).toEqual({ error: "licenceExists" });
    const edited = parseLicenceForm(form({ state: "Suspended", city: "Lyon" }));
    if (edited.error) throw new Error(edited.error);
    expect(await saveLicence(env.DB, edited.value, "edit")).toEqual({});
    expect(await row("M1")).toMatchObject({ state: "Suspended", city: "Lyon", personId: "old" });
    expect(parseLicenceForm(form({ validFrom: "nope" })).error).toBe("licenceDate");
    expect(parseLicenceForm(form({ personId: "" })).error).toBe("licencePerson");
    expect(parseLicenceForm(form({ number: "" })).error).toBe("licenceNumber");
    expect((await saveLicence(env.DB, { ...parsed.value, personId: "nobody" }, "edit")).error).toBe("licencePerson");
  });

  it("lists current Adherents with no valid Licence, and marks differing names or birth date", async () => {
    await importLicences(env.DB, sample.replace('"03/05/1992"', '"03/05/1992"').replace('"Éluard","Zoé"', '"Eluard","Zoe"'));
    await linkLicence(env.DB, "L104", "l1");
    await db.update(licences).set({ birthDate: "1914-11-10" }).where(eq(licences.number, "L104"));
    const page = await getLicencesPage(env.DB, "2027-01-15");
    // ada and zoe hold a valid Licence; l1 has one with another birth date but still valid.
    expect(page.missing).toEqual([]);
    const marks = Object.fromEntries(page.linked.map((l) => [l.number, l.differs]));
    expect(marks).toEqual({ L100: false, L101: false, L102: false, L104: true });
    expect(page.unlinked.map((l) => l.number)).toEqual(["L103"]);

    const later = await getLicencesPage(env.DB, "2028-01-01");
    expect(later.missing.map((p) => p.id).sort()).toEqual(["ada", "l1", "zoe"]);
    const old = await getLicencesPage(env.DB, "2026-08-01");
    expect(old.linked.every((l) => !l.valid)).toBe(true);
    // An expired state is not valid even within the dates.
    expect(page.linked.find((l) => l.number === "L102")!.valid).toBe(false);
  });

  it("suggests the one person with the same names for a row to link, and hides skipped rows", async () => {
    await importLicences(env.DB, sample);
    const page = await getLicencesPage(env.DB, "2027-01-15");
    expect(page.unlinked.map((l) => [l.number, l.suggestion])).toEqual([["L104", null], ["L103", null]]);
    await db.update(licences).set({ firstName: "Old", surname: "timer" }).where(eq(licences.number, "L104"));
    expect((await getLicencesPage(env.DB, "2027-01-15")).unlinked.find((l) => l.number === "L104")!.suggestion).toBe("old");
    await skipLicence(env.DB, "L103");
    expect((await getLicencesPage(env.DB, "2027-01-15")).unlinked.map((l) => l.number)).toEqual(["L104"]);
  });

  it("names what differs from the person record", async () => {
    await importLicences(env.DB, sample);
    expect(differences({ firstName: "Ada", surname: "Byron", birthDate: "1990-12-11" }, { firstName: "ada", surname: "Lovelace", birthDate: "1990-12-10" })).toEqual(["surname", "birthDate"]);
    await db.update(licences).set({ surname: "Byron" }).where(eq(licences.number, "L100"));
    expect(await licenceDifferences(env.DB, (await row("L100"))!)).toEqual(["surname"]);
    expect(await licenceDifferences(env.DB, (await row("L103"))!)).toEqual([]);
  });

  it("tells an Adherent with no Licence from one with an expired Licence", async () => {
    await importLicences(env.DB, sample);
    const page = await getLicencesPage(env.DB, "2028-01-01");
    expect(page.missing.find((p) => p.id === "ada")).toMatchObject({ reason: "expired", teams: [] });
    await db.delete(licences).where(eq(licences.personId, "l1"));
    expect((await getLicencesPage(env.DB, "2028-01-01")).missing.find((p) => p.id === "l1")!.reason).toBe("none");
  });

  it("shows an Adherent their own Licence without the contact data", async () => {
    await importLicences(env.DB, sample);
    const own = await listOwnLicences(env.DB, "ada");
    expect(own).toEqual([{ number: "L100", firstName: "Ada", surname: "Lovelace", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31" }]);
    const data = await call(recordLoader, "/me", await cookieFor("ada@example.org"));
    const json = JSON.stringify(data);
    expect(json).toContain("L100");
    for (const secret of ["ada.licence@example.org", "0611223344", "Haute", "75011", "Paris"]) expect(json).not.toContain(secret);
  });

  it("is for Admins only", async () => {
    await db.update(people).set({ email: "zoe@example.org" }).where(eq(people.id, "zoe"));
    expect(((await call(adminLoader, "/admin/licences", await cookieFor("zoe@example.org"))) as Response).status).toBe(403);
    const data = (await call(adminLoader, "/admin/licences", await cookieFor("boss@example.org"))) as { missing: unknown[] };
    expect(Array.isArray(data.missing)).toBe(true);
  });

  it("refuses a file that is not a Licence export", async () => {
    expect(await importLicences(env.DB, "hello")).toEqual({ error: "licenceFile" });
  });
});
