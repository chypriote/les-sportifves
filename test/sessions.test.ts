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
  user,
  verification,
} from "../app/db/schema";
import { loader as personLoader, action as personAction } from "../app/routes/admin-person";
import { loader as sessionLoader, action as sessionAction } from "../app/routes/session";
import { loader as sessionsLoader } from "../app/routes/sessions";
import { mondaysBetween, sessionState } from "../app/sessions";
import { ensureSessions, getSessionPage, listRegistered, listSessions, registerAdherent, setSessionLead, unregister } from "../app/sessions.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const TODAY = "2026-11-29";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [mondayRegistrations, mondaySessions, sessionLeads, memberships, people, seasons, session, verification, user])
    await db.delete(table);
  await db.insert(seasons).values([
    { id: "s1", name: "2026-27", startDate: "2026-09-01", endDate: "2026-10-31", isCurrent: true },
    { id: "s2", name: "2027-28", startDate: "2027-09-01", endDate: "2027-09-30", isCurrent: false },
  ]);
  await db.insert(people).values([
    { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    { id: "lead", firstName: "Lea", surname: "D", email: "lead@example.org" },
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org" },
    { id: "bob", firstName: "Bob", surname: "K", email: "bob@example.org" },
    { id: "old", firstName: "Old", surname: "O", email: "old@example.org" },
    { id: "gone", firstName: "Gone", surname: "G", email: "gone@example.org" },
  ]);
  await db.insert(memberships).values([
    { id: "m-lead", personId: "lead", seasonId: "s1" },
    { id: "m-ada", personId: "ada", seasonId: "s1" },
    { id: "m-bob", personId: "bob", seasonId: "s1" },
    { id: "m-gone", personId: "gone", seasonId: "s1", endDate: "2026-10-01" },
    { id: "m-next", personId: "bob", seasonId: "s2" },
  ]);
});

describe("Monday Sessions", () => {
  it("are one for each Monday between the Season's dates, both included", () => {
    expect(mondaysBetween("2026-09-01", "2026-10-31")).toEqual([
      "2026-09-07",
      "2026-09-14",
      "2026-09-21",
      "2026-09-28",
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
    ]);
    expect(mondaysBetween("2026-09-07", "2026-09-14")).toEqual(["2026-09-07", "2026-09-14"]);
  });

  it("are made for the current Season, once, and never for a Draft Season", async () => {
    await ensureSessions(env.DB);
    await ensureSessions(env.DB);
    const rows = await db.select().from(mondaySessions);
    expect(rows).toHaveLength(8);
    expect(new Set(rows.map((r) => r.seasonId))).toEqual(new Set(["s1"]));
  });

  it("keep their registrations when more are made", async () => {
    await ensureSessions(env.DB);
    const [s] = await db.select().from(mondaySessions);
    await registerAdherent(env.DB, s.id, "ada", TODAY);
    await ensureSessions(env.DB);
    expect(await db.select().from(mondayRegistrations)).toHaveLength(1);
  });
});

describe("past Seasons' Sessions", () => {
  it("are listed to Admins only, and open read only", async () => {
    await db.insert(seasons).values({ id: "s0", name: "2025-26", startDate: "2025-09-01", endDate: "2025-09-30", isCurrent: false });
    await db.insert(mondaySessions).values({ id: "old-session", seasonId: "s0", date: "2025-09-01" });
    await ensureSessions(env.DB);
    expect((await listSessions(env.DB)).map((s) => s.id)).not.toContain("old-session");
    expect((await listSessions(env.DB, true)).map((s) => s.id)).toContain("old-session");
    expect(await getSessionPage(env.DB, "old-session", TODAY, { canEdit: true, isAdmin: false })).toBeNull();
    const page = await getSessionPage(env.DB, "old-session", TODAY, { canEdit: true, isAdmin: true });
    expect(page).toMatchObject({ editable: false });
    await expect(registerAdherent(env.DB, "old-session", "ada", TODAY)).rejects.toBeInstanceOf(Response);
  });
});

describe("Session Lead role", () => {
  it("is given for one Season to an Adherent with a current Membership, and removed", async () => {
    expect(await setSessionLead(env.DB, "ada", "s1", true, TODAY)).toEqual({});
    expect(await db.select().from(sessionLeads)).toEqual([{ personId: "ada", seasonId: "s1" }]);
    expect(await setSessionLead(env.DB, "ada", "s1", true, TODAY)).toEqual({});
    expect(await db.select().from(sessionLeads)).toHaveLength(1);
    expect(await setSessionLead(env.DB, "ada", "s1", false, TODAY)).toEqual({});
    expect(await db.select().from(sessionLeads)).toHaveLength(0);
  });

  it("is refused without a current Membership for that Season", async () => {
    expect(await setSessionLead(env.DB, "ada", "s2", true, TODAY)).toEqual({ error: "noMembership" });
    expect(await setSessionLead(env.DB, "gone", "s1", true, TODAY)).toEqual({ error: "noMembership" });
    expect(await setSessionLead(env.DB, "old", "s1", true, TODAY)).toEqual({ error: "noMembership" });
    expect(await db.select().from(sessionLeads)).toHaveLength(0);
  });
});

describe("Monday Registrations", () => {
  let sessionId: string;
  beforeEach(async () => {
    await ensureSessions(env.DB);
    sessionId = (await db.select().from(mondaySessions).where(eq(mondaySessions.date, "2026-09-07")))[0].id;
  });

  it("go to Adherents of the current Season only", async () => {
    expect(await registerAdherent(env.DB, sessionId, "ada", TODAY)).toEqual({});
    for (const id of ["old", "gone", "nobody"]) {
      expect(await registerAdherent(env.DB, sessionId, id, TODAY)).toEqual({ error: "notAdherent" });
    }
    expect((await listRegistered(env.DB, sessionId)).map((r) => r.personId)).toEqual(["ada"]);
  });

  it("keep one entry for a person and refuse a cancelled Session", async () => {
    await registerAdherent(env.DB, sessionId, "ada", TODAY);
    await registerAdherent(env.DB, sessionId, "ada", TODAY);
    expect(await db.select().from(mondayRegistrations)).toHaveLength(1);
    await db.update(mondaySessions).set({ cancelled: true }).where(eq(mondaySessions.id, sessionId));
    expect(await registerAdherent(env.DB, sessionId, "bob", TODAY)).toEqual({ error: "sessionCancelled" });
  });

  it("keep the time of each registration and list the earliest first", async () => {
    await db.insert(mondayRegistrations).values([
      { id: "r1", sessionId, personId: "bob", createdAt: "2026-09-01T10:00:00.000Z" },
      { id: "r2", sessionId, personId: "ada", createdAt: "2026-09-01T09:00:00.000Z" },
    ]);
    const list = await listRegistered(env.DB, sessionId);
    expect(list.map((r) => r.personId)).toEqual(["ada", "bob"]);
    expect(list[0].createdAt).toBe("2026-09-01T09:00:00.000Z");
    await registerAdherent(env.DB, sessionId, "lead", TODAY);
    const row = (await db.select().from(mondayRegistrations).where(eq(mondayRegistrations.personId, "lead")))[0];
    expect(Date.now() - Date.parse(row.createdAt)).toBeLessThan(10_000);
    expect((await listRegistered(env.DB, sessionId)).at(-1)?.personId).toBe("lead");
  });

  it("are removed", async () => {
    await registerAdherent(env.DB, sessionId, "ada", TODAY);
    await unregister(env.DB, sessionId, "ada");
    expect(await listRegistered(env.DB, sessionId)).toEqual([]);
  });
});

describe("Monday Session pages", () => {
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
  function form(fields: Record<string, string>) {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  }
  const run = async (fn: () => unknown) => {
    try {
      return await fn();
    } catch (e) {
      return e as Response;
    }
  };
  const call = (fn: unknown, path: string, cookie: string, params: Record<string, string>, body?: FormData) =>
    run(() =>
      (fn as (a: never) => unknown)({
        request: new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, body }),
        params,
        context: {},
      } as never),
    );
  let sessionId: string;
  beforeEach(async () => {
    await ensureSessions(env.DB);
    sessionId = (await db.select().from(mondaySessions).where(eq(mondaySessions.date, "2026-09-07")))[0].id;
    await db.insert(sessionLeads).values({ personId: "lead", seasonId: "s1" });
    await registerAdherent(env.DB, sessionId, "ada", TODAY);
  });

  it("show the registered list to Session Leads and Admins only, and the Sessions to every Adherent", async () => {
    const out = (await call(sessionLoader, "/sessions/x", "", { id: sessionId })) as Response;
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("/sign-in");
    for (const email of ["nobody@example.org", "gone@example.org"]) {
      const cookie = await cookieFor(email);
      expect(((await call(sessionLoader, "/sessions/x", cookie, { id: sessionId })) as Response).status).toBe(403);
      expect(((await call(sessionsLoader, "/sessions", cookie, {})) as Response).status).toBe(403);
    }
    const adaCookie = await cookieFor("ada@example.org");
    expect(await call(sessionLoader, "/sessions/x", adaCookie, { id: sessionId })).toMatchObject({ registered: [], canEdit: false });
    for (const email of ["nobody@example.org", "ada@example.org", "gone@example.org"]) {
      const cookie = await cookieFor(email);
      const add = form({ intent: "add", personId: "bob" });
      expect(((await call(sessionAction, "/sessions/x", cookie, { id: sessionId }, add)) as Response).status).toBe(403);
    }
    expect(await db.select().from(mondayRegistrations)).toHaveLength(1);
    for (const email of ["lead@example.org", "boss@example.org"]) {
      const cookie = await cookieFor(email);
      const page = (await call(sessionLoader, "/sessions/x", cookie, { id: sessionId })) as { registered: { personId: string }[] };
      expect(page.registered.map((r) => r.personId)).toEqual(["ada"]);
      expect(await call(sessionsLoader, "/sessions", cookie, {})).toMatchObject({ sessions: expect.any(Array) });
    }
  });

  it("do not give a Session Lead of another Season the list", async () => {
    await db.delete(sessionLeads);
    await db.insert(sessionLeads).values({ personId: "bob", seasonId: "s2" });
    const cookie = await cookieFor("bob@example.org");
    expect(await call(sessionLoader, "/sessions/x", cookie, { id: sessionId })).toMatchObject({ registered: [], canEdit: false });
    const add = form({ intent: "add", personId: "ada" });
    expect(((await call(sessionAction, "/sessions/x", cookie, { id: sessionId }, add)) as Response).status).toBe(403);
  });

  it("let a Session Lead add and remove Adherents, and offer only current Adherents", async () => {
    const cookie = await cookieFor("lead@example.org");
    await call(sessionAction, "/sessions/x", cookie, { id: sessionId }, form({ intent: "add", personId: "bob" }));
    expect((await listRegistered(env.DB, sessionId)).map((r) => r.personId)).toEqual(["ada", "bob"]);
    expect(await call(sessionAction, "/sessions/x", cookie, { id: sessionId }, form({ intent: "add", personId: "old" }))).toEqual({
      error: "notAdherent",
    });
    await call(sessionAction, "/sessions/x", cookie, { id: sessionId }, form({ intent: "remove", personId: "ada" }));
    expect((await listRegistered(env.DB, sessionId)).map((r) => r.personId)).toEqual(["bob"]);
    const page = (await call(sessionLoader, "/sessions/x", cookie, { id: sessionId })) as { candidates: { id: string }[] };
    expect(page.candidates.map((c) => c.id).sort()).toEqual(["ada", "lead"]);
  });

  it("let only an Admin cancel a Session", async () => {
    const lead = await cookieFor("lead@example.org");
    const denied = (await call(sessionAction, "/sessions/x", lead, { id: sessionId }, form({ intent: "cancel" }))) as Response;
    expect(denied.status).toBe(403);
    expect((await db.select().from(mondaySessions).where(eq(mondaySessions.id, sessionId)))[0].cancelled).toBe(false);
    const boss = await cookieFor("boss@example.org");
    await call(sessionAction, "/sessions/x", boss, { id: sessionId }, form({ intent: "cancel" }));
    expect((await db.select().from(mondaySessions).where(eq(mondaySessions.id, sessionId)))[0].cancelled).toBe(true);
  });

  it("list past and upcoming Sessions with state, Invitation count and the next Session", async () => {
    await db.insert(mondaySessions).values([
      { id: "next", seasonId: "s1", date: "2099-01-04" },
      { id: "later", seasonId: "s1", date: "2099-01-11", cancelled: true },
    ]);
    await db.insert(mondayInvitations).values([
      { id: "i1", sessionId: "next", personId: "ada" },
      { id: "i2", sessionId: "next", personId: "bob" },
    ]);
    const cookie = await cookieFor("ada@example.org");
    const page = (await call(sessionsLoader, "/sessions", cookie, {})) as {
      tab: string;
      next: { id: string; invited: number; state: string };
      past: { date: string; state: string }[];
      upcoming: { id: string; state: string }[];
      defaultInvitations: number | null;
      isAdmin: boolean;
    };
    expect(page.tab).toBe("past");
    expect(page.next).toMatchObject({ id: "next", invited: 2, state: "upcoming" });
    expect(page.upcoming.map((s) => [s.id, s.state])).toEqual([["next", "upcoming"], ["later", "cancelled"]]);
    expect(page.past[0].date > page.past.at(-1)!.date).toBe(true);
    expect(new Set(page.past.map((s) => s.state))).toEqual(new Set(["played"]));
    const tab = (await call(sessionsLoader, "/sessions?tab=upcoming", cookie, {})) as typeof page;
    expect(tab.tab).toBe("upcoming");
    // Only Admins get the default Invitation count.
    expect(page.isAdmin).toBe(false);
    expect(page.defaultInvitations).toBeNull();
    const admin = (await call(sessionsLoader, "/sessions", await cookieFor("boss@example.org"), {})) as typeof page;
    expect(admin).toMatchObject({ isAdmin: true, defaultInvitations: 15 });
    expect(sessionState({ date: "2026-11-29", cancelled: false }, "2026-11-29")).toBe("upcoming");
    expect(sessionState({ date: "2026-11-22", cancelled: false }, "2026-11-29")).toBe("played");
    expect(sessionState({ date: "2026-11-22", cancelled: true }, "2026-11-29")).toBe("cancelled");
  });

  it("let an Admin give and remove the Session Lead role from the person page", async () => {
    const cookie = await cookieFor("boss@example.org");
    const give = form({ intent: "setSessionLead", seasonId: "s1", isLead: "on" });
    await call(personAction, "/admin/people/ada", cookie, { id: "ada" }, give);
    expect(await db.select().from(sessionLeads).where(eq(sessionLeads.personId, "ada"))).toHaveLength(1);
    const page = (await call(personLoader, "/admin/people/ada", cookie, { id: "ada" })) as {
      memberships: { seasonId: string; isSessionLead: boolean }[];
    };
    expect(page.memberships.map((m) => m.isSessionLead)).toEqual([true]);
    await call(personAction, "/admin/people/ada", cookie, { id: "ada" }, form({ intent: "setSessionLead", seasonId: "s1" }));
    expect(await db.select().from(sessionLeads).where(eq(sessionLeads.personId, "ada"))).toHaveLength(0);
    const refused = await call(personAction, "/admin/people/old", cookie, { id: "old" }, give);
    expect(refused).toEqual({ error: "noMembership" });
  });
});
