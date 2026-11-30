import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { memberships, people, seasons, session, teamPlayers, teams, user, verification } from "../app/db/schema";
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

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [teamPlayers, teams, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db
    .insert(seasons)
    .values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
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

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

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
  const mailbox: string[] = [];
  async function cookieFor(email: string | null) {
    if (!email) return "";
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
  const req = (path: string, cookie: string, body?: FormData) =>
    new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, body });
  const run = async (fn: () => unknown) => {
    try {
      return await fn();
    } catch (e) {
      return e as Response;
    }
  };
  const call = (module: "list" | "new" | "person", kind: "loader" | "action", path: string, cookie: string, body?: FormData) => {
    const args = { request: req(path, cookie, body), params: { id: "p1" }, context: {} } as never;
    const fns = { list: { loader: listLoader, action: undefined }, new: { loader: newLoader, action: newAction }, person: { loader: personLoader, action: personAction } };
    return run(() => (fns[module][kind]! as (a: never) => unknown)(args));
  };

  beforeEach(async () => {
    await db.insert(people).values({ id: "p1", firstName: "Ada", surname: "L", email: "ada@example.org" });
    await db.insert(people).values({ id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true });
    await db.insert(memberships).values({ id: "m1", personId: "p1", seasonId: "2026-27" });
  });

  it("turn away a signed-out person (to sign-in), a Visitor and an Adherent", async () => {
    const out = (await call("list", "loader", "/admin/people", "")) as Response;
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("/sign-in");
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
});

describe("Admin people list", () => {
  const today = "2026-12-05";
  const rows = (filter: Partial<{ query: string; team: string; former: boolean }> = {}) =>
    listAdminPeople(env.DB, today, { query: "", team: "", former: false, ...filter });

  beforeEach(async () => {
    await db.insert(people).values([
      { id: "p1", firstName: "Ada", surname: "Zed", email: "ada@example.org" },
      { id: "p2", firstName: "Éloïse", surname: "Bar", email: "eloise@example.org" },
      { id: "old", firstName: "Old", surname: "Timer", email: "old@example.org" },
      { id: "boss", firstName: "Boss", surname: "Admin", isAdmin: true },
    ]);
    await db.insert(memberships).values([
      { id: "m1", personId: "p1", seasonId: "2026-27" },
      { id: "m2", personId: "p2", seasonId: "2026-27" },
      { id: "m3", personId: "old", seasonId: "2026-27", endDate: "2026-10-01" },
    ]);
    await db.insert(teams).values({ id: "t1", seasonId: "2026-27", name: "Reds", format: "five", captainId: "p2" });
    await db.insert(teams).values({ id: "t2", seasonId: "2026-27", name: "Blues", format: "seven", captainId: "boss", captain2Id: "p1" });
    await db.insert(teamPlayers).values([{ teamId: "t1", personId: "p1" }]);
  });

  it("sorts by surname and hides the Anciens by default", async () => {
    expect((await rows()).map((p) => p.id)).toEqual(["boss", "p2", "p1"]);
    expect((await rows({ former: true })).map((p) => p.id)).toEqual(["boss", "p2", "old", "p1"]);
  });

  it("marks roles, Team and the missing Medical Certificate", async () => {
    const all = await rows({ former: true });
    const by = Object.fromEntries(all.map((p) => [p.id, p]));
    expect(by.boss).toMatchObject({ isAdmin: true, isCaptain: true, isFormer: false, teamNames: ["Blues"] });
    expect(by.p2).toMatchObject({ isCaptain: true, teamNames: ["Reds"], missingCertificate: true });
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
});

describe("person page status", () => {
  it("marks Admins, Captains (first or second) and former Adherents, and lists current Teams", async () => {
    await db.insert(people).values([
      { id: "c1", firstName: "Cy", surname: "A", email: "c1@example.org" },
      { id: "c2", firstName: "Di", surname: "B", email: "c2@example.org" },
      { id: "old", firstName: "Ol", surname: "D", email: "old@example.org" },
      { id: "boss", firstName: "Bo", surname: "S", email: "boss@example.org", isAdmin: true },
    ]);
    await db.insert(memberships).values([
      { id: "mc1", personId: "c1", seasonId: "2026-27" },
      { id: "mc2", personId: "c2", seasonId: "2026-27" },
    ]);
    await db.insert(teams).values({ id: "t7", name: "Sept", format: "seven", seasonId: "2026-27", captainId: "c1", captain2Id: "c2" });
    const status = (id: string, isAdmin = false) => getPersonStatus(env.DB, { id, isAdmin }, "2026-10-01");
    expect(await status("c1")).toEqual({ teams: ["Sept"], isCaptain: true, isFormer: false });
    expect(await status("c2")).toMatchObject({ isCaptain: true, isFormer: false });
    expect(await status("old")).toEqual({ teams: [], isCaptain: false, isFormer: true });
    expect(await status("boss", true)).toMatchObject({ isCaptain: false, isFormer: false });
  });
});
