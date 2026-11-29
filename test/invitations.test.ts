import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import {
  memberships,
  mondayInvitations,
  mondayRegistrations,
  mondaySessions,
  people,
  seasons,
  session,
  sessionLeads,
  settings,
  user,
  verification,
} from "../app/db/schema";
import { loader as sessionLoader, action as sessionAction } from "../app/routes/session";
import { loader as sessionsLoader, action as sessionsAction } from "../app/routes/sessions";
import {
  addInvitation,
  getDefaultInvitations,
  inviteFirst,
  orderedRegistered,
  removeInvitation,
  getSessionPage,
  saveNote,
  setDefaultInvitations,
} from "../app/sessions.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const TODAY = "2026-11-29";
const names = ["ada", "bob", "cy", "di", "ed"];

async function register(sessionId: string, personId: string, at: string) {
  await db.insert(mondayRegistrations).values({ id: `${sessionId}-${personId}`, sessionId, personId, createdAt: at });
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [mondayInvitations, mondayRegistrations, mondaySessions, sessionLeads, settings, memberships, people, seasons, session, verification, user])
    await db.delete(table);
  await db.insert(seasons).values([
    { id: "s0", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30", isCurrent: false },
    { id: "s1", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    { id: "lead", firstName: "Lea", surname: "D", email: "lead@example.org" },
    { id: "outsider", firstName: "Out", surname: "O", email: "out@example.org" },
    ...names.map((n) => ({ id: n, firstName: n, surname: "X", email: `${n}@example.org` })),
  ]);
  await db.insert(memberships).values([
    ...["lead", ...names].map((p) => ({ id: `m-${p}`, personId: p, seasonId: "s1" })),
  ]);
  await db.insert(sessionLeads).values({ personId: "lead", seasonId: "s1" });
  await db.insert(mondaySessions).values([
    { id: "old1", seasonId: "s0", date: "2026-06-22" },
    { id: "a", seasonId: "s1", date: "2026-09-07" },
    { id: "b", seasonId: "s1", date: "2026-09-14" },
    { id: "c", seasonId: "s1", date: "2026-09-21", cancelled: true },
    { id: "d", seasonId: "s1", date: "2026-09-28" },
  ]);
});

describe("the order of the registered list", () => {
  it("puts people not invited at the last held Session first, then fewest attended, then earliest registered", async () => {
    for (const [i, p] of names.entries()) await register("a", p, `2026-09-01T10:00:0${i}.000Z`);
    for (const p of ["ada", "bob", "cy"]) await addInvitation(env.DB, "a", p, TODAY);
    for (const [p, at] of [["cy", "4"], ["ed", "3"], ["ada", "2"], ["bob", "1"], ["di", "0"]]) await register("b", p, `2026-09-02T10:00:0${at}.000Z`);
    expect((await orderedRegistered(env.DB, "b")).map((r) => [r.personId, r.leftOut, r.count])).toEqual([
      ["di", true, 0],
      ["ed", true, 0],
      ["bob", false, 1],
      ["ada", false, 1],
      ["cy", false, 1],
    ]);
  });

  it("skips a cancelled Session when it looks for the last held Session", async () => {
    for (const p of ["ada", "bob", "cy"]) await register("b", p, `2026-09-01T10:0${p.length}:00.000Z`);
    await addInvitation(env.DB, "b", "ada", TODAY);
    // c is cancelled but has registrations in which everybody is "not invited": it must not count.
    for (const p of ["ada", "bob", "cy", "di"]) await register("c", p, "2026-09-02T10:00:00.000Z");
    for (const p of ["ada", "bob", "cy", "di"]) await register("d", p, "2026-09-03T10:00:00.000Z");
    const rows = await orderedRegistered(env.DB, "d");
    expect(rows.map((r) => [r.personId, r.leftOut])).toEqual([
      ["bob", true],
      ["cy", true],
      ["di", false],
      ["ada", false],
    ]);
  });

  it("counts the Sessions attended this Season, a cancelled one excluded, before the Session itself", async () => {
    for (const s of ["a", "b"]) await addInvitation(env.DB, s, "ada", TODAY);
    await db.insert(mondayInvitations).values({ id: "x", sessionId: "c", personId: "bob" });
    await addInvitation(env.DB, "b", "bob", TODAY);
    await addInvitation(env.DB, "d", "cy", TODAY);
    for (const p of ["ada", "bob", "cy", "di"]) await register("d", p, "2026-09-03T10:00:00.000Z");
    const rows = await orderedRegistered(env.DB, "d");
    const counts = Object.fromEntries(rows.map((r) => [r.personId, r.count]));
    expect(counts).toEqual({ ada: 2, bob: 1, cy: 0, di: 0 });
    // all registered at d; b (last held) had ada, bob invited and nobody else registered there.
    expect(rows.map((r) => r.personId)).toEqual(["cy", "di", "bob", "ada"]);
  });

  it("uses the previous Season's counts and the previous Session's priority for the first Session of a Season", async () => {
    await db.delete(mondaySessions).where(eq(mondaySessions.id, "a"));
    await db.insert(mondaySessions).values({ id: "old0", seasonId: "s0", date: "2026-06-15" });
    await db.insert(mondaySessions).values({ id: "a", seasonId: "s1", date: "2026-09-07" });
    await db.insert(mondayInvitations).values({ id: "i0", sessionId: "old0", personId: "ada" });
    await register("old1", "ada", "2026-06-20T10:00:00.000Z");
    await register("old1", "bob", "2026-06-20T10:00:01.000Z");
    await register("old1", "cy", "2026-06-20T10:00:02.000Z");
    await db.insert(mondayInvitations).values([
      { id: "i1", sessionId: "old1", personId: "ada" },
      { id: "i2", sessionId: "old1", personId: "bob" },
    ]);
    for (const [p, s] of [["ada", "1"], ["bob", "2"], ["cy", "3"], ["di", "0"]]) await register("a", p, `2026-09-01T10:00:0${s}.000Z`);
    const rows = await orderedRegistered(env.DB, "a");
    expect(rows.map((r) => [r.personId, r.leftOut, r.count])).toEqual([
      ["cy", true, 0],
      ["di", false, 0],
      ["bob", false, 1],
      ["ada", false, 2],
    ]);
  });
});

describe("Invitations", () => {
  beforeEach(async () => {
    for (const [i, p] of names.entries()) await register("a", p, `2026-09-01T10:00:0${i}.000Z`);
  });

  it("invite the first n of the list, 15 by default, and an Admin changes the default", async () => {
    expect(await getDefaultInvitations(env.DB)).toBe(15);
    expect(await setDefaultInvitations(env.DB, 3)).toEqual({});
    expect(await getDefaultInvitations(env.DB)).toBe(3);
    expect(await setDefaultInvitations(env.DB, 0)).toEqual({ error: "invitationCount" });
    expect(await setDefaultInvitations(env.DB, 2.5)).toEqual({ error: "invitationCount" });
    expect(await getDefaultInvitations(env.DB)).toBe(3);
    await inviteFirst(env.DB, "a", 2);
    expect((await db.select().from(mondayInvitations)).map((r) => r.personId).sort()).toEqual(["ada", "bob"]);
    await inviteFirst(env.DB, "a", 99);
    expect(await db.select().from(mondayInvitations)).toHaveLength(5);
  });

  describe("balanced by gender", () => {
    const setGenders = async (genders: Record<string, "woman" | "man" | "non_binary_woman" | "non_binary_man" | null>) => {
      for (const [id, gender] of Object.entries(genders)) await db.update(people).set({ gender }).where(eq(people.id, id));
    };
    const invitedIds = async () => (await db.select().from(mondayInvitations)).map((r) => r.personId).sort();

    it("alternate women and men along the registration order, starting with the first person's gender", async () => {
      await setGenders({ ada: "woman", bob: "non_binary_woman", cy: "woman", di: "man", ed: "non_binary_man" });
      await inviteFirst(env.DB, "a", 4);
      expect(await invitedIds()).toEqual(["ada", "bob", "di", "ed"]);
    });

    it("start with a man when a man registered first", async () => {
      await setGenders({ ada: "man", bob: "woman", cy: "woman", di: "woman", ed: "man" });
      await inviteFirst(env.DB, "a", 3);
      expect(await invitedIds()).toEqual(["ada", "bob", "ed"]);
    });

    it("take the rest from the other gender, in order, when one runs out", async () => {
      await setGenders({ ada: "woman", bob: "woman", cy: "woman", di: "woman", ed: "man" });
      await inviteFirst(env.DB, "a", 4);
      expect(await invitedIds()).toEqual(["ada", "bob", "cy", "ed"]);
    });

    it("tick people with no gender last", async () => {
      await setGenders({ ada: null, bob: "woman", cy: "man", di: null, ed: "woman" });
      await inviteFirst(env.DB, "a", 3);
      expect(await invitedIds()).toEqual(["bob", "cy", "ed"]);
      await inviteFirst(env.DB, "a", 5);
      expect(await invitedIds()).toEqual(names);
    });

    it("show a gender mark on every person and a tally on each list", async () => {
      await setGenders({ ada: "woman", bob: "non_binary_man", cy: "man", di: null, ed: "non_binary_woman" });
      await inviteFirst(env.DB, "a", 2);
      const page = await getSessionPage(env.DB, "a", TODAY, { canEdit: true, isAdmin: false });
      expect(page!.registered.map((r) => [r.personId, r.side])).toEqual([
        ["ada", "women"],
        ["bob", "men"],
        ["cy", "men"],
        ["di", null],
        ["ed", "women"],
      ]);
      expect(page!.invited.map((i) => [i.name, i.side])).toEqual([
        ["ada X", "women"],
        ["bob X", "men"],
      ]);
      expect(page!.tally).toEqual({ registered: { women: 2, men: 2 }, invited: { women: 1, men: 1 } });
      const adherentPage = await getSessionPage(env.DB, "a", TODAY, { canEdit: false, isAdmin: false });
      expect(adherentPage!.invited.map((i) => i.side)).toEqual(["women", "men"]);
      expect(adherentPage!.tally.invited).toEqual({ women: 1, men: 1 });
    });
  });

  it("are picked and dropped by hand, and can add a person who was not registered", async () => {
    await inviteFirst(env.DB, "a", 1);
    expect(await removeInvitation(env.DB, "a", "ada")).toEqual({});
    expect(await addInvitation(env.DB, "a", "outsider", TODAY)).toEqual({ error: "notAdherent" });
    await db.insert(people).values({ id: "walkin", firstName: "Walk", surname: "In", email: "w@example.org" });
    await db.insert(memberships).values({ id: "m-walkin", personId: "walkin", seasonId: "s1" });
    expect(await addInvitation(env.DB, "a", "walkin", TODAY)).toEqual({});
    expect(await addInvitation(env.DB, "a", "walkin", TODAY)).toEqual({});
    expect((await db.select().from(mondayInvitations)).map((r) => r.personId)).toEqual(["walkin"]);
  });

  it("can be edited for a past Session but not for a cancelled one", async () => {
    expect(await addInvitation(env.DB, "a", "ed", TODAY)).toEqual({});
    expect(await addInvitation(env.DB, "c", "ed", TODAY)).toEqual({ error: "sessionCancelled" });
    expect(await inviteFirst(env.DB, "c", 2)).toEqual({ error: "sessionCancelled" });
  });
});

describe("the note", () => {
  it("is one text per Session, with who saved it and when, and the last save wins", async () => {
    await saveNote(env.DB, "a", "lead", "Bring bibs");
    await saveNote(env.DB, "a", "boss", "Field 2");
    const [s] = await db.select().from(mondaySessions).where(eq(mondaySessions.id, "a"));
    expect(s.note).toBe("Field 2");
    expect(s.noteSavedBy).toBe("boss");
    expect(Date.now() - Date.parse(s.noteSavedAt!)).toBeLessThan(10_000);
  });
});

describe("Monday Session pages for each viewer", () => {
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
  function form(fields: Record<string, string>) {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  }
  const call = async (fn: unknown, cookie: string, params: Record<string, string>, body?: FormData) => {
    try {
      return await (fn as (a: never) => unknown)({
        request: new Request(ORIGIN + "/sessions/x", { method: body ? "POST" : "GET", headers: { cookie }, body }),
        params,
        context: {},
      } as never);
    } catch (e) {
      return e as Response;
    }
  };
  type Page = {
    registered: { personId: string; count: number }[];
    invited: { name: string; personId?: string }[];
    note: { text: string; savedBy: string; savedAt: string } | null;
    adherentCounts?: unknown[];
    canEdit: boolean;
  };

  beforeEach(async () => {
    for (const [i, p] of names.entries()) await register("a", p, `2026-09-01T10:00:0${i}.000Z`);
    await inviteFirst(env.DB, "a", 2);
    await saveNote(env.DB, "a", "lead", "Bring bibs");
  });

  it("show Adherents the Invitation list in short form and the note, nothing else", async () => {
    const page = (await call(sessionLoader, await cookieFor("cy@example.org"), { id: "a" })) as Page;
    expect(page.invited.map((i) => i.name)).toEqual(["ada X", "bob X"]);
    expect(page.invited.every((i) => i.personId === undefined)).toBe(true);
    expect(page.note).toMatchObject({ text: "Bring bibs", savedBy: "Lea D" });
    expect(page.registered).toEqual([]);
    expect(page.canEdit).toBe(false);
    expect(page.adherentCounts).toBeUndefined();
    expect(((await call(sessionsLoader, await cookieFor("cy@example.org"), {})) as { sessions: unknown[] }).sessions.length).toBeGreaterThan(4);
  });

  it("keep Adherents from changing anything, and Visitors out", async () => {
    const cookie = await cookieFor("cy@example.org");
    for (const body of [
      form({ intent: "inviteFirst", count: "5" }),
      form({ intent: "invite", personId: "ed" }),
      form({ intent: "saveNote", note: "hack" }),
    ]) {
      expect(((await call(sessionAction, cookie, { id: "a" }, body)) as Response).status).toBe(403);
    }
    expect(((await call(sessionsAction, cookie, {}, form({ intent: "setDefault", count: "4" }))) as Response).status).toBe(403);
    const lead = await cookieFor("lead@example.org");
    expect(((await call(sessionsAction, lead, {}, form({ intent: "setDefault", count: "4" }))) as Response).status).toBe(403);
    expect(await getDefaultInvitations(env.DB)).toBe(15);
    expect(((await call(sessionLoader, await cookieFor("out@example.org"), { id: "a" })) as Response).status).toBe(403);
    expect((await db.select().from(mondayInvitations)).length).toBe(2);
  });

  it("show Session Leads the order and the counts, and let them invite, drop, add and write the note", async () => {
    const cookie = await cookieFor("lead@example.org");
    const page = (await call(sessionLoader, cookie, { id: "a" })) as Page;
    expect(page.canEdit).toBe(true);
    expect(page.registered.map((r) => r.personId)).toEqual(names);
    expect(page.adherentCounts).toBeUndefined();
    await call(sessionAction, cookie, { id: "a" }, form({ intent: "inviteFirst", count: "3" }));
    expect((await db.select().from(mondayInvitations)).length).toBe(3);
    await call(sessionAction, cookie, { id: "a" }, form({ intent: "uninvite", personId: "ada" }));
    await call(sessionAction, cookie, { id: "a" }, form({ intent: "invite", personId: "ed" }));
    expect((await db.select().from(mondayInvitations).where(eq(mondayInvitations.sessionId, "a"))).map((r) => r.personId).sort()).toEqual(["bob", "cy", "ed"]);
    await call(sessionAction, cookie, { id: "a" }, form({ intent: "saveNote", note: "New note" }));
    expect((await db.select().from(mondaySessions).where(eq(mondaySessions.id, "a")))[0]).toMatchObject({ note: "New note", noteSavedBy: "lead" });
  });

  it("show Admins each Adherent's count, and let only them change the default", async () => {
    const cookie = await cookieFor("boss@example.org");
    const page = (await call(sessionLoader, cookie, { id: "b" })) as Page;
    expect(page.adherentCounts).toHaveLength(6);
    expect(page.adherentCounts).toContainEqual(expect.objectContaining({ personId: "ada", count: 1 }));
    await call(sessionsAction, cookie, {}, form({ intent: "setDefault", count: "4" }));
    expect(await getDefaultInvitations(env.DB)).toBe(4);
    const list = (await call(sessionsLoader, cookie, {})) as { defaultInvitations: number };
    expect(list.defaultInvitations).toBe(4);
  });

  it("use the default number when a Session Lead invites without typing one", async () => {
    await setDefaultInvitations(env.DB, 4);
    const cookie = await cookieFor("lead@example.org");
    await call(sessionAction, cookie, { id: "a" }, form({ intent: "inviteFirst", count: "" }));
    expect((await db.select().from(mondayInvitations)).length).toBe(4);
  });
});
