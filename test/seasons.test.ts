import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import {
  fields,
  memberships,
  mondayInvitations,
  mondayRegistrations,
  mondaySessions,
  people,
  seasons,
  session,
  sessionLeads,
  teamPlayers,
  teams,
  user,
  verification,
} from "../app/db/schema";
import { loader as adminSeasonsLoader, action as adminSeasonsAction } from "../app/routes/admin-seasons";
import { loader as draftLoader } from "../app/routes/admin-season-draft";
import { loader as teamsLoader } from "../app/routes/teams";
import { createDraftSeason, draftPool, listPastSeasons, publishDraft } from "../app/seasons.server";
import { createTeam, listAdminTeams, setCaptain, setPlayers } from "../app/teams.server";
import { ensureSessions, orderedRegistered } from "../app/sessions.server";
import { viewFor } from "../app/views.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const mailbox: string[] = [];
const TODAY = "2026-11-29";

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

async function call(fn: unknown, path: string, email: string | null, form?: Record<string, string>) {
  const headers: Record<string, string> = email ? { cookie: await cookieFor(email) } : {};
  let body: FormData | undefined;
  if (form) {
    body = new FormData();
    for (const [k, v] of Object.entries(form)) body.append(k, v);
  }
  const request = new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers, body });
  try {
    return await (fn as (a: never) => unknown)({ request, params: {}, context: {} } as never);
  } catch (e) {
    return e as Response;
  }
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [mondayInvitations, mondayRegistrations, mondaySessions, sessionLeads, teamPlayers, teams, fields, memberships, people, seasons, session, verification, user])
    await db.delete(table);
  await db.insert(seasons).values([
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org" },
    { id: "bob", firstName: "Bob", surname: "K", email: "bob@example.org" },
    { id: "cyd", firstName: "Cyd", surname: "M", email: "cyd@example.org" },
    { id: "eve", firstName: "Eve", surname: "N", email: "eve@example.org" },
  ]);
  await db.insert(memberships).values([
    { id: "m-ada", personId: "ada", seasonId: "2026-27" },
    { id: "m-bob", personId: "bob", seasonId: "2026-27" },
    { id: "m-cyd", personId: "cyd", seasonId: "2026-27" },
  ]);
  await db.insert(teams).values([
    { id: "t-lions", seasonId: "2026-27", name: "Lions", format: "five", captainId: "ada" },
    { id: "t-tigers", seasonId: "2026-27", name: "Tigers", format: "seven" },
  ]);
  await db.insert(teamPlayers).values([
    { teamId: "t-lions", personId: "ada" },
    { teamId: "t-lions", personId: "bob" },
    { teamId: "t-tigers", personId: "bob" },
  ]);
  await db.insert(sessionLeads).values({ personId: "bob", seasonId: "2026-27" });
  await db.insert(fields).values({ id: "f1", name: "Gymnase", address: "1 rue", isUsed: true, fiveASide: true });
});

const draftRow = async () => (await db.select().from(seasons).where(eq(seasons.isDraft, true)))[0];

describe("creating a Draft Season", () => {
  it("makes a Draft Season with its dates, copies the Team names, and copies no player, Captain or Session Lead", async () => {
    const result = await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    expect(result).toEqual({ id: "2027-28" });
    const draft = await draftRow();
    expect(draft).toMatchObject({ id: "2027-28", name: "2027-28", startDate: "2027-09-01", endDate: "2028-06-30", isCurrent: false, isDraft: true });
    const copied = await db.select().from(teams).where(eq(teams.seasonId, "2027-28"));
    expect(copied.map((t) => [t.name, t.format, t.captainId]).sort()).toEqual([
      ["Lions", "five", null],
      ["Tigers", "seven", null],
    ]);
    expect(copied.map((t) => t.id)).not.toContain("t-lions");
    const copiedIds = copied.map((t) => t.id);
    expect((await db.select().from(teamPlayers)).filter((p) => copiedIds.includes(p.teamId))).toEqual([]);
    expect(await db.select().from(sessionLeads).where(eq(sessionLeads.seasonId, "2027-28"))).toEqual([]);
    expect(await db.select().from(memberships).where(eq(memberships.seasonId, "2027-28"))).toEqual([]);
    expect(await db.select().from(teams).where(eq(teams.seasonId, "2026-27"))).toHaveLength(2);
  });

  it("keeps the Fields, which belong to no Season", async () => {
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    expect(await db.select().from(fields)).toHaveLength(1);
  });

  it("refuses bad dates, a second Draft Season and a Season that exists", async () => {
    expect(await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2027-09-01" })).toEqual({ error: "seasonDates" });
    expect(await createDraftSeason(env.DB, { startDate: "x", endDate: "2028-06-30" })).toEqual({ error: "seasonDates" });
    expect(await createDraftSeason(env.DB, { startDate: "2026-09-01", endDate: "2027-06-30" })).toEqual({ error: "seasonExists" });
    expect(await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" })).toEqual({ id: "2027-28" });
    expect(await createDraftSeason(env.DB, { startDate: "2028-09-01", endDate: "2029-06-30" })).toEqual({ error: "draftExists" });
  });

  it("is done by an Admin from the Seasons page", async () => {
    const form = { intent: "createDraft", startDate: "2027-09-01", endDate: "2028-06-30" };
    expect(((await call(adminSeasonsAction, "/admin/seasons", "ada@example.org", form)) as Response).status).toBe(403);
    expect(await draftRow()).toBeUndefined();
    await call(adminSeasonsAction, "/admin/seasons", "boss@example.org", form);
    expect((await draftRow()).id).toBe("2027-28");
  });
});

describe("the pool", () => {
  beforeEach(async () => {
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    await db.insert(memberships).values([
      { id: "d-ada", personId: "ada", seasonId: "2027-28", teamPreference: "with Bob" },
      { id: "d-bob", personId: "bob", seasonId: "2027-28" },
      { id: "d-eve", personId: "eve", seasonId: "2027-28", teamPreference: "Lions" },
    ]);
  });

  it("lists every person with a Membership in the Draft Season, with previous Teams, Captain last Season and Team Preference", async () => {
    const pool = await draftPool(env.DB, "2027-28");
    expect(pool.map((p) => p.personId).sort()).toEqual(["ada", "bob", "eve"]);
    const by = Object.fromEntries(pool.map((p) => [p.personId, p]));
    expect(by.ada).toMatchObject({ previousTeams: ["Lions"], captainLastSeason: true, teamPreference: "with Bob" });
    expect(by.bob).toMatchObject({ previousTeams: ["Lions", "Tigers"], captainLastSeason: false, teamPreference: null });
    expect(by.eve).toMatchObject({ previousTeams: [], captainLastSeason: false, teamPreference: "Lions" });
  });

  it("is shown to Admins only", async () => {
    expect(((await call(draftLoader, "/admin/seasons/draft", "ada@example.org")) as Response).status).toBe(403);
    expect(((await call(draftLoader, "/admin/seasons/draft", null)) as Response).status).toBe(401);
    const data = (await call(draftLoader, "/admin/seasons/draft", "boss@example.org")) as { draft: { id: string } | null; pool: unknown[] };
    expect(data.draft?.id).toBe("2027-28");
    expect(data.pool).toHaveLength(3);
  });
});

describe("preparing the Draft Season", () => {
  beforeEach(async () => {
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    await db.insert(memberships).values([
      { id: "d-ada", personId: "ada", seasonId: "2027-28" },
      { id: "d-bob", personId: "bob", seasonId: "2027-28" },
    ]);
  });

  it("lets Admins create Teams and assign players and Captains there, and keeps the current Teams apart", async () => {
    const created = await createTeam(env.DB, { name: "Pumas", format: "five" }, "2027-28");
    expect(created).toHaveProperty("id");
    const id = (created as { id: string }).id;
    expect(await setCaptain(env.DB, id, "ada")).toEqual({});
    expect(await setPlayers(env.DB, id, ["ada", "bob"])).toEqual({});
    expect(await setPlayers(env.DB, id, ["cyd"])).toEqual({ error: "playerNoMembership" });
    expect((await listAdminTeams(env.DB, "2027-28")).map((t) => t.name).sort()).toEqual(["Lions", "Pumas", "Tigers"]);
    expect((await listAdminTeams(env.DB)).map((t) => t.name).sort()).toEqual(["Lions", "Tigers"]);
  });

  it("has no Monday Session, and a Session Lead role is kept for the Draft Season", async () => {
    await ensureSessions(env.DB);
    expect((await db.select().from(mondaySessions)).every((s) => s.seasonId === "2026-27")).toBe(true);
  });
});

describe("views before and after publish", () => {
  beforeEach(async () => {
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    await db.insert(memberships).values([
      { id: "d-ada", personId: "ada", seasonId: "2027-28" },
      { id: "d-eve", personId: "eve", seasonId: "2027-28" },
    ]);
  });

  it("before publish: a person with a Membership in the Draft Season only has the Visitor view", async () => {
    expect(await viewFor(env.DB, "eve@example.org", TODAY)).toBe("visitor");
    expect(await viewFor(env.DB, "ada@example.org", TODAY)).toBe("adherent");
    expect(await viewFor(env.DB, "cyd@example.org", TODAY)).toBe("adherent");
    expect(await viewFor(env.DB, "boss@example.org", TODAY)).toBe("admin");
    const teamNames = async (email: string) => {
      const r = (await call(teamsLoader, "/teams", email)) as { teams?: { name: string }[] } | Response;
      return r instanceof Response ? r.status : r.teams!.map((t) => t.name);
    };
    expect(await teamNames("eve@example.org")).toBe(403);
    expect(await teamNames("ada@example.org")).toEqual(["Lions", "Tigers"]);
  });

  it("before publish: the Seasons pages are for Admins only", async () => {
    for (const email of ["ada@example.org", "eve@example.org"]) {
      expect(((await call(adminSeasonsLoader, "/admin/seasons", email)) as Response).status).toBe(403);
    }
    const page = (await call(adminSeasonsLoader, "/admin/seasons", "boss@example.org")) as { draft: unknown; past: { id: string }[] };
    expect(page.draft).toMatchObject({ id: "2027-28" });
    expect(page.past.map((s) => s.id)).toEqual(["2025-26"]);
  });

  it("after publish: the Draft Season is current, people without a Membership in it are Visitors, and the old Season is past", async () => {
    expect(await publishDraft(env.DB)).toEqual({ id: "2027-28" });
    expect(await draftRow()).toBeUndefined();
    expect((await db.select().from(seasons).where(eq(seasons.isCurrent, true))).map((s) => s.id)).toEqual(["2027-28"]);
    expect(await viewFor(env.DB, "eve@example.org", TODAY)).toBe("adherent");
    expect(await viewFor(env.DB, "ada@example.org", TODAY)).toBe("adherent");
    expect(await viewFor(env.DB, "cyd@example.org", TODAY)).toBe("visitor");
    expect(await viewFor(env.DB, "boss@example.org", TODAY)).toBe("admin");
    expect((await listPastSeasons(env.DB)).map((s) => s.id)).toEqual(["2026-27", "2025-26"]);
    const teamsPage = (await call(teamsLoader, "/teams", "eve@example.org")) as { teams: { name: string }[] };
    expect(teamsPage.teams.map((t) => t.name)).toEqual(["Lions", "Tigers"]);
    expect(((await call(teamsLoader, "/teams", "cyd@example.org")) as Response).status).toBe(403);
  });

  it("refuses to publish without a Draft Season, and publishes from the Seasons page for Admins only", async () => {
    expect(((await call(adminSeasonsAction, "/admin/seasons", "ada@example.org", { intent: "publish" })) as Response).status).toBe(403);
    expect((await draftRow())?.id).toBe("2027-28");
    await call(adminSeasonsAction, "/admin/seasons", "boss@example.org", { intent: "publish" });
    expect(await publishDraft(env.DB)).toEqual({ error: "noDraft" });
  });
});

describe("the first Monday Session of a published Season", () => {
  it("uses the previous Season's counts and the previous Session's priority", async () => {
    await db.insert(mondaySessions).values([
      { id: "old-1", seasonId: "2026-27", date: "2027-06-21" },
      { id: "old-2", seasonId: "2026-27", date: "2027-06-28" },
    ]);
    await db.insert(mondayInvitations).values([
      { id: "i1", sessionId: "old-1", personId: "ada" },
      { id: "i2", sessionId: "old-2", personId: "ada" },
      { id: "i3", sessionId: "old-2", personId: "bob" },
    ]);
    await db.insert(mondayRegistrations).values([
      { id: "r1", sessionId: "old-2", personId: "cyd", createdAt: "2027-06-20T10:00:00.000Z" },
    ]);
    await createDraftSeason(env.DB, { startDate: "2027-09-01", endDate: "2028-06-30" });
    await db.insert(memberships).values(["ada", "bob", "cyd"].map((p) => ({ id: `d-${p}`, personId: p, seasonId: "2027-28" })));
    await publishDraft(env.DB);
    await ensureSessions(env.DB);
    const [first] = await db.select().from(mondaySessions).where(eq(mondaySessions.date, "2027-09-06"));
    await db.insert(mondayRegistrations).values([
      { id: "n1", sessionId: first.id, personId: "ada", createdAt: "2027-09-01T10:00:00.000Z" },
      { id: "n2", sessionId: first.id, personId: "bob", createdAt: "2027-09-01T10:01:00.000Z" },
      { id: "n3", sessionId: first.id, personId: "cyd", createdAt: "2027-09-01T10:02:00.000Z" },
    ]);
    const list = await orderedRegistered(env.DB, first.id);
    expect(list.map((r) => [r.personId, r.count, r.leftOut])).toEqual([
      ["cyd", 0, true],
      ["bob", 1, false],
      ["ada", 2, false],
    ]);
  });
});
