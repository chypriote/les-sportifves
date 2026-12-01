import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { licences, memberships, people, teamPlayers, teams } from "../app/db/schema";
import {
  addMembership,
  createPerson,
  getPersonStatus,
  listAdminPeople,
  parsePersonForm,
  setAdmin,
  updateMembership,
  updatePerson,
  type PersonInput,
} from "../app/people.server";
import { loader as listLoader } from "../app/routes/admin-people";
import { loader as newLoader, action as newAction } from "../app/routes/admin-person-new";
import { loader as personLoader, action as personAction } from "../app/routes/admin-person";
import { viewFor } from "../app/views.server";
import { db, resetDb, addCurrentSeason, addPerson, addMembership as seedMembership, cookieFor, formData, callRoute } from "./harness";

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
});

const input = (over: Partial<PersonInput> = {}): PersonInput => ({
  firstName: "Ada",
  surname: "Lovelace",
  email: "ada@example.org",
  phone: null,
  gender: null,
  birthDate: null,
  payerEmails: [],
  ...over,
});

const form = formData;

describe("person form", () => {
  it("reads every field, lower-cases emails and splits payer emails", () => {
    const r = parsePersonForm(
      form({
        firstName: " Ada ",
        surname: "Lovelace",
        email: "Ada@Example.org",
        phone: "0612345678",
        gender: "non_binary_woman",
        birthDate: "1990-12-10",
        payerEmails: "Mum@Example.org, dad@example.org\nmum@example.org",
      }),
    );
    expect(r).toEqual({
      value: {
        firstName: "Ada",
        surname: "Lovelace",
        email: "ada@example.org",
        phone: "0612345678",
        gender: "non_binary_woman",
        birthDate: "1990-12-10",
        payerEmails: ["mum@example.org", "dad@example.org"],
      },
    });
  });

  it("turns empty optional fields into null", () => {
    const r = parsePersonForm(form({ firstName: "A", surname: "B", email: "", phone: "", gender: "", birthDate: "" }));
    expect(r.value).toMatchObject({ email: null, phone: null, gender: null, birthDate: null, payerEmails: [] });
  });

  it.each([
    [{ firstName: "" }, "firstName"],
    [{ surname: " " }, "surname"],
    [{ email: "nope" }, "email"],
    [{ gender: "robot" }, "gender"],
    [{ birthDate: "10/12/1990" }, "birthDate"],
    [{ payerEmails: "ok@example.org, bad" }, "payerEmails"],
  ])("refuses %j", (over, error) => {
    expect(parsePersonForm(form({ firstName: "A", surname: "B", ...over })).error).toBe(error);
  });
});

describe("people", () => {
  it("refuses an email that another person has, whatever its case", async () => {
    expect(await createPerson(env.DB, input())).toMatchObject({ id: expect.any(String) });
    expect(await createPerson(env.DB, input({ firstName: "Bob", email: "ADA@example.org" }))).toMatchObject({
      error: "emailTaken",
      owner: { name: "Ada Lovelace" },
    });
    const r = await createPerson(env.DB, input({ firstName: "Bob", email: "bob@example.org" }));
    const id = (r as { id: string }).id;
    expect(await updatePerson(env.DB, id, input({ email: "ada@example.org" }))).toEqual({ error: "emailTaken" });
    expect(await updatePerson(env.DB, id, input({ firstName: "Bobby", email: "bob@example.org" }))).toEqual({});
  });

  it("keeps every field, including payer emails", async () => {
    const full = input({
      phone: "06",
      gender: "man",
      birthDate: "1990-01-02",
      payerEmails: ["mum@example.org"],
    });
    const { id } = (await createPerson(env.DB, full)) as { id: string };
    const [row] = await db.select().from(people);
    expect(row).toMatchObject({ id, ...full, isAdmin: false });
  });

  it("never gives sign-in to a payer email", async () => {
    await createPerson(env.DB, input({ payerEmails: ["mum@example.org"] }));
    const { id } = (await createPerson(env.DB, input({ email: "x@example.org" }))) as { id: string };
    await addMembership(env.DB, { personId: id, seasonId: "2026-27", teamPreference: null });
    expect(await viewFor(env.DB, "mum@example.org", "2026-11-29")).toBe("visitor");
  });
});

describe("Memberships", () => {
  async function person(email: string | null = "ada@example.org") {
    return ((await createPerson(env.DB, input({ email }))) as { id: string }).id;
  }

  it("adds one for a Season, with a Team Preference, once per Season", async () => {
    const personId = await person();
    expect(await addMembership(env.DB, { personId, seasonId: "2026-27", teamPreference: "with Bob" })).toEqual({});
    expect(await addMembership(env.DB, { personId, seasonId: "2026-27", teamPreference: null })).toEqual({
      error: "membershipExists",
    });
    expect(await addMembership(env.DB, { personId, seasonId: "nope", teamPreference: null })).toEqual({
      error: "season",
    });
    const [m] = await db.select().from(memberships);
    expect(m).toMatchObject({ personId, seasonId: "2026-27", teamPreference: "with Bob", endDate: null });
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-29")).toBe("adherent");
  });

  it("edits the Team Preference and ends with an end date, from which the person is a Visitor", async () => {
    const personId = await person();
    await addMembership(env.DB, { personId, seasonId: "2026-27", teamPreference: null });
    const [m] = await db.select().from(memberships);
    expect(await updateMembership(env.DB, m.id, { teamPreference: "Les Rouges", endDate: "2026-12-01" })).toEqual({});
    expect((await db.select().from(memberships))[0]).toMatchObject({ teamPreference: "Les Rouges", endDate: "2026-12-01" });
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-30")).toBe("adherent");
    expect(await viewFor(env.DB, "ada@example.org", "2026-12-01")).toBe("visitor");
    expect(await updateMembership(env.DB, m.id, { teamPreference: null, endDate: "soon" })).toEqual({ error: "endDate" });
    await updateMembership(env.DB, m.id, { teamPreference: null, endDate: null });
    expect(await viewFor(env.DB, "ada@example.org", "2026-12-01")).toBe("adherent");
  });

  it("gives the Adherent view at once when an Admin adds the email of a signed-in person", async () => {
    const personId = await person(null);
    await addMembership(env.DB, { personId, seasonId: "2026-27", teamPreference: null });
    expect(await viewFor(env.DB, "late@example.org", "2026-11-29")).toBe("visitor");
    await updatePerson(env.DB, personId, input({ email: "Late@example.org" }));
    expect(await viewFor(env.DB, "late@example.org", "2026-11-29")).toBe("adherent");
  });
});

describe("Admin role", () => {
  it("is given and removed, with no Season involved", async () => {
    const { id } = (await createPerson(env.DB, input())) as { id: string };
    await setAdmin(env.DB, id, true);
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-29")).toBe("admin");
    await setAdmin(env.DB, id, false);
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-29")).toBe("visitor");
  });
});

describe("Admin pages", () => {
  const call = (module: "list" | "new" | "person", kind: "loader" | "action", path: string, cookie: string, body?: FormData) => {
    const fns = { list: { loader: listLoader, action: undefined }, new: { loader: newLoader, action: newAction }, person: { loader: personLoader, action: personAction } };
    return callRoute(fns[module][kind], { path, cookie, params: { id: "p1" } }, body);
  };

  beforeEach(async () => {
    await addPerson({ id: "p1", firstName: "Ada", surname: "L", email: "ada@example.org" });
    await addPerson({ id: "boss", firstName: "Boss", surname: "B", isAdmin: true });
    await seedMembership("p1", "2026-27", { id: "m1" });
  });

  it("turn away a signed-out person (to sign-in), a Visitor and an Adherent", async () => {
    const out = (await call("list", "loader", "/admin/people", "")) as Response;
    expect(out.status).toBe(401);
    for (const email of ["nobody@example.org", "ada@example.org"]) {
      const cookie = await cookieFor(email);
      for (const [m, k, body] of [
        ["list", "loader"],
        ["new", "loader"],
        ["new", "action", form({ firstName: "X", surname: "Y" })],
        ["person", "loader"],
        ["person", "action", form({ intent: "setAdmin", isAdmin: "on" })],
      ] as const) {
        const res = (await call(m, k, "/admin/people", cookie, body)) as Response;
        expect(res.status).toBe(403);
      }
    }
    expect((await db.select().from(people)).length).toBe(2);
    expect((await db.select().from(people).where(eq(people.id, "p1")))[0].isAdmin).toBe(false);
  });

  it("let an Admin list, add and edit people and Memberships", async () => {
    const cookie = await cookieFor("boss@example.org");
    const listed = (await call("list", "loader", "/admin/people", cookie)) as { people: unknown[] };
    expect(listed.people).toHaveLength(2);

    const added = (await call("new", "action", "/admin/people/new", cookie, form({ firstName: "Cy", surname: "D", email: "cy@example.org" }))) as Response;
    expect(added.status).toBe(302);
    const dup = await call("new", "action", "/admin/people/new", cookie, form({ firstName: "Cy", surname: "D", email: "CY@example.org" }));
    expect(dup).toMatchObject({ error: "emailTaken", owner: { name: "Cy D" }, values: { firstName: "Cy", email: "CY@example.org" } });

    const page = (await call("person", "loader", "/admin/people/p1", cookie)) as { memberships: unknown[]; seasons: unknown[] };
    expect(page.memberships).toHaveLength(1);
    expect(page.seasons).toHaveLength(1);

    await call("person", "action", "/admin/people/p1", cookie, form({ intent: "updateMembership", membershipId: "m1", teamPreference: "Reds", endDate: "2026-12-01" }));
    expect((await db.select().from(memberships))[0]).toMatchObject({ teamPreference: "Reds", endDate: "2026-12-01" });

    await call("person", "action", "/admin/people/p1", cookie, form({ intent: "setAdmin", isAdmin: "on" }));
    expect(await viewFor(env.DB, "ada@example.org", "2026-12-05")).toBe("admin");
    await call("person", "action", "/admin/people/p1", cookie, form({ intent: "setAdmin" }));
    expect(await viewFor(env.DB, "ada@example.org", "2026-12-05")).toBe("visitor");
  });

  it("refuse an Admin who removes their own Admin role", async () => {
    const cookie = await cookieFor("boss@example.org");
    const page = (await callRoute(personLoader, { path: "/admin/people/boss", cookie, params: { id: "boss" } })) as { isSelf: boolean };
    expect(page.isSelf).toBe(true);
    expect(((await call("person", "loader", "/admin/people/p1", cookie)) as { isSelf: boolean }).isSelf).toBe(false);

    const res = (await callRoute(personAction, { path: "/admin/people/boss", cookie, params: { id: "boss" } }, form({ intent: "setAdmin" }))) as Response;
    expect(res.status).toBe(403);
    expect(await viewFor(env.DB, "boss@example.org", "2026-12-05")).toBe("admin");
  });
});

describe("Admin people list", () => {
  const today = "2026-12-05";
  const rows = (filter: Partial<{ query: string; team: string; former: boolean; adherent: "yes" | "no" | "" }> = {}) =>
    listAdminPeople(env.DB, today, { query: "", team: "", former: false, ...filter });

  beforeEach(async () => {
    await addPerson({ id: "p1", firstName: "Ada", surname: "Zed", email: "ada@example.org" });
    await addPerson({ id: "p2", firstName: "Éloïse", surname: "Bar", email: "eloise@example.org" });
    await addPerson({ id: "old", firstName: "Old", surname: "Timer" });
    await addPerson({ id: "boss", firstName: "Boss", surname: "Admin", isAdmin: true, email: null });
    await seedMembership("p1", "2026-27", { id: "m1" });
    await seedMembership("p2", "2026-27");
    await seedMembership("old", "2026-27", { endDate: "2026-10-01" });
    await db.insert(licences).values({ number: "L1", personId: "p1", firstName: "Ada", surname: "Zed", state: "Active", validFrom: "2000-01-01", validUntil: "2999-12-31" });
    await db.insert(teams).values({ id: "t1", seasonId: "2026-27", name: "Reds", format: "five", captainId: "p2" });
    await db.insert(teams).values({ id: "t2", seasonId: "2026-27", name: "Blues", format: "seven", captainId: "boss", captain2Id: "p1" });
    await db.insert(teamPlayers).values([{ teamId: "t1", personId: "p1" }]);
  });

  it("sorts by surname and hides the Anciens by default", async () => {
    expect((await rows()).map((p) => p.id)).toEqual(["boss", "p2", "p1"]);
    expect((await rows({ former: true })).map((p) => p.id)).toEqual(["boss", "p2", "old", "p1"]);
  });

  it("marks roles, Team and the missing Licence", async () => {
    const all = await rows({ former: true });
    const by = Object.fromEntries(all.map((p) => [p.id, p]));
    expect(by.boss).toMatchObject({ isAdmin: true, isCaptain: true, isFormer: false, teamNames: ["Blues"] });
    expect(by.p2).toMatchObject({ isCaptain: true, teamNames: ["Reds"], missingLicence: true });
    expect(by.p1.missingLicence).toBe(false);
    expect(by.old.missingLicence).toBe(false);
    expect(by.boss.missingLicence).toBe(false);
    expect(by.p1).toMatchObject({ isCaptain: true, teamNames: ["Blues", "Reds"] });
    expect(by.old.isFormer).toBe(true);
  });

  it("filters by name or e-mail (accents ignored) and by Team", async () => {
    expect((await rows({ query: "eloise" })).map((p) => p.id)).toEqual(["p2"]);
    expect((await rows({ query: "ADA@EX" })).map((p) => p.id)).toEqual(["p1"]);
    expect((await rows({ team: "Reds" })).map((p) => p.id)).toEqual(["p2", "p1"]);
    expect((await rows({ team: "Blues" })).map((p) => p.id)).toEqual(["boss", "p1"]);
    expect(await rows({ team: "Greens" })).toEqual([]);
  });

  it("filters Adherents and non-Adherents of the current Season", async () => {
    expect((await rows({ adherent: "yes" })).map((p) => p.id)).toEqual(["p2", "p1"]);
    expect((await rows({ adherent: "no" })).map((p) => p.id)).toEqual(["boss", "old"]);
  });
});

describe("person page status", () => {
  it("marks Admins, Captains (first or second) and former Adherents, and lists current Teams", async () => {
    await addPerson({ id: "c1", firstName: "Cy", surname: "A" });
    await addPerson({ id: "c2", firstName: "Di", surname: "B" });
    await addPerson({ id: "old", firstName: "Ol", surname: "D" });
    await addPerson({ id: "boss", firstName: "Bo", surname: "S", isAdmin: true });
    await seedMembership("c1", "2026-27");
    await seedMembership("c2", "2026-27");
    await db.insert(teams).values({ id: "t7", name: "Sept", format: "seven", seasonId: "2026-27", captainId: "c1", captain2Id: "c2" });
    const status = (id: string, isAdmin = false) => getPersonStatus(env.DB, { id, isAdmin }, "2026-10-01");
    expect(await status("c1")).toEqual({ teams: ["Sept"], isCaptain: true, isFormer: false });
    expect(await status("c2")).toMatchObject({ isCaptain: true, isFormer: false });
    expect(await status("old")).toEqual({ teams: [], isCaptain: false, isFormer: true });
    expect(await status("boss", true)).toMatchObject({ isCaptain: false, isFormer: false });
  });
});
