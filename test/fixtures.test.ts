import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { fields, fixtures, memberships, opponentGroups, opponents, people, seasons, session, teamPlayers, teams, user, verification } from "../app/db/schema";
import {
  createFixture,
  deleteOpponent,
  getOpponentPage,
  getTeamFeed,
  listOpponents,
  listTeamFixtures,
  renameOpponent,
  setOpponentGroup,
  setOpponentArchived,
  setOpponentKits,
  updateFixture,
  type FixtureInput,
} from "../app/fixtures.server";
import { action as adminFixtureAction, loader as adminFixtureLoader } from "../app/routes/admin-fixture";
import { action as adminOpponentsAction } from "../app/routes/admin-opponents";
import { action as opponentAction, loader as opponentLoader } from "../app/routes/opponent";
import { loader as teamLoader } from "../app/routes/team";
import { loader as teamFeedLoader } from "../app/routes/team-calendar";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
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

async function call(fn: unknown, path: string, email: string | null, params: Record<string, string> = {}, form?: Record<string, string | string[]>) {
  const headers: Record<string, string> = email ? { cookie: await cookieFor(email) } : {};
  let body: FormData | undefined;
  if (form) {
    body = new FormData();
    for (const [k, v] of Object.entries(form)) for (const x of [v].flat()) body.append(k, x);
  }
  const request = new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers, body });
  try {
    return await (fn as (a: never) => unknown)({ request, params, context: {} } as never);
  } catch (e) {
    return e as Response;
  }
}

const base: FixtureInput = {
  date: "2026-10-04",
  kickoff: "10:30",
  opponentId: "",
  newOpponent: "FC Rivaux",
  isHome: true,
  fieldId: "home",
  newFieldName: "",
  newFieldAddress: "",
  status: "scheduled",
  note: "",
  ourScore: "",
  theirScore: "",
};

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [fixtures, opponentGroups, opponents, teamPlayers, teams, fields, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(people).values([
    { id: "adh", firstName: "Ada", surname: "Adh", email: "adh@example.org" },
    { id: "cap", firstName: "Cap", surname: "Tain", email: "cap@example.org" },
    { id: "boss", firstName: "Boss", surname: "Bureau", email: "boss@example.org", isAdmin: true },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "adh", seasonId: "2026-27" },
    { id: "m2", personId: "cap", seasonId: "2026-27" },
  ]);
  await db.insert(teams).values([
    { id: "t7", seasonId: "2026-27", name: "Condors", format: "seven", captainId: "cap" },
    { id: "t5", seasonId: "2026-27", name: "Aigles", format: "five" },
  ]);
  await db.insert(fields).values({ id: "home", name: "Stade Nord", address: "1 rue du Stade", isUsed: true, sevenASide: true });
});

describe("Fixtures", () => {
  it("creates a Fixture with a new Opponent and an existing Field, in the Team's Season", async () => {
    const made = (await createFixture(env.DB, "t7", base)) as { id: string };
    const [row] = await db.select().from(fixtures).where(eq(fixtures.id, made.id));
    expect(row).toMatchObject({ seasonId: "2026-27", teamId: "t7", date: "2026-10-04", kickoff: "10:30", isHome: true, status: "scheduled", ourScore: null });
    expect((await db.select().from(opponents)).map((o) => o.name)).toEqual(["FC Rivaux"]);
  });

  it("picks an existing Opponent and adds an away Field with a name and an address only", async () => {
    await db.insert(opponents).values({ id: "o1", name: "AS Voisins" });
    const made = (await createFixture(env.DB, "t7", {
      ...base,
      opponentId: "o1",
      newOpponent: "",
      isHome: false,
      fieldId: "",
      newFieldName: "Parc Sud",
      newFieldAddress: "3 avenue Foch",
    })) as { id: string };
    expect(await db.select().from(opponents)).toHaveLength(1);
    const [row] = await db.select().from(fixtures).where(eq(fixtures.id, made.id));
    const [field] = await db.select().from(fields).where(eq(fields.id, row.fieldId!));
    expect(field).toMatchObject({ name: "Parc Sud", address: "3 avenue Foch", isUsed: false, fiveASide: false, sevenASide: false });
  });

  it("refuses bad input and leaves no Opponent or Field behind", async () => {
    expect(await createFixture(env.DB, "t5", base)).toEqual({ error: "fixtureTeam" });
    expect(await createFixture(env.DB, "nope", base)).toEqual({ error: "fixtureTeam" });
    expect(await createFixture(env.DB, "t7", { ...base, date: "04/10/2026" })).toEqual({ error: "fixtureDate" });
    expect(await createFixture(env.DB, "t7", { ...base, kickoff: "25:00" })).toEqual({ error: "fixtureKickoff" });
    expect(await createFixture(env.DB, "t7", { ...base, status: "lost" })).toEqual({ error: "fixtureStatus" });
    expect(await createFixture(env.DB, "t7", { ...base, ourScore: "3" })).toEqual({ error: "fixtureScore" });
    expect(await createFixture(env.DB, "t7", { ...base, newOpponent: " " })).toEqual({ error: "fixtureOpponent" });
    expect(await createFixture(env.DB, "t7", { ...base, fieldId: "", newFieldName: "Parc" })).toEqual({ error: "fixtureField" });
    expect(await db.select().from(opponents)).toHaveLength(0);
    expect(await db.select().from(fields)).toHaveLength(1);
    expect(await db.select().from(fixtures)).toHaveLength(0);
  });

  it("keeps a cancelled Fixture in the list with its status", async () => {
    await createFixture(env.DB, "t7", { ...base, status: "cancelled" });
    expect(await listTeamFixtures(env.DB, "t7")).toMatchObject([{ status: "cancelled", opponent: "FC Rivaux", field: "Stade Nord" }]);
  });

  it("postpones a Fixture with a note, then sets the new date on the same Fixture", async () => {
    const { id } = (await createFixture(env.DB, "t7", base)) as { id: string };
    const [o] = await db.select().from(opponents);
    const same = { ...base, opponentId: o.id, newOpponent: "" };
    await updateFixture(env.DB, id, { ...same, status: "postponed", note: "à jouer plus tard" });
    expect(await listTeamFixtures(env.DB, "t7")).toMatchObject([{ id, status: "postponed", note: "à jouer plus tard" }]);
    await updateFixture(env.DB, id, { ...same, date: "2026-11-15", status: "scheduled" });
    expect(await listTeamFixtures(env.DB, "t7")).toMatchObject([{ id, date: "2026-11-15", status: "scheduled" }]);
    expect(await db.select().from(fixtures)).toHaveLength(1);
  });

  it("records a score once played", async () => {
    const { id } = (await createFixture(env.DB, "t7", base)) as { id: string };
    const [o] = await db.select().from(opponents);
    await updateFixture(env.DB, id, { ...base, opponentId: o.id, newOpponent: "", ourScore: "3", theirScore: "1" });
    expect(await listTeamFixtures(env.DB, "t7")).toMatchObject([{ ourScore: 3, theirScore: 1 }]);
    expect(await updateFixture(env.DB, "nope", base)).toEqual({ error: "fixtureNotFound" });
  });
});

describe("Opponents", () => {
  it("renames an Opponent and deletes one that has no Fixture", async () => {
    await createFixture(env.DB, "t7", base);
    await db.insert(opponents).values({ id: "free", name: "Libre" });
    const used = (await listOpponents(env.DB)).find((o) => o.name === "FC Rivaux")!;
    expect(used.fixtureCount).toBe(1);
    expect(await renameOpponent(env.DB, used.id, "  Rivaux FC ")).toEqual({});
    expect(await renameOpponent(env.DB, used.id, " ")).toEqual({ error: "opponentName" });
    expect(await renameOpponent(env.DB, "nope", "X")).toEqual({ error: "opponentNotFound" });
    expect(await deleteOpponent(env.DB, used.id)).toEqual({ error: "opponentHasFixtures" });
    expect(await deleteOpponent(env.DB, "free")).toEqual({});
    expect((await db.select().from(opponents)).map((o) => o.name)).toEqual(["Rivaux FC"]);
  });
});

describe("Opponent colours", () => {
  it("stores a home and an away kit of 1 to 3 colours, shown in the list and on the Opponent page", async () => {
    await db.insert(opponents).values({ id: "opp", name: "Libre" });
    expect((await listOpponents(env.DB))[0]).toMatchObject({ kitHome: null, kitAway: null });
    expect(await setOpponentKits(env.DB, "opp", { home: ["#444B52", "#e8833a"], away: ["#e8833a"] })).toEqual({});
    expect((await listOpponents(env.DB))[0]).toMatchObject({ kitHome: ["#444b52", "#e8833a"], kitAway: ["#e8833a"] });
    expect((await getOpponentPage(env.DB, "opp"))?.opponent).toMatchObject({ kitHome: ["#444b52", "#e8833a"], kitAway: ["#e8833a"] });
    expect(await setOpponentKits(env.DB, "opp", { home: [], away: ["#e8833a"] })).toEqual({});
    expect((await listOpponents(env.DB))[0]).toMatchObject({ kitHome: null, kitAway: ["#e8833a"] });
  });

  it("refuses more than 3 colours, a text that is not a colour, and an unknown Opponent", async () => {
    await db.insert(opponents).values({ id: "opp", name: "Libre" });
    expect(await setOpponentKits(env.DB, "opp", { home: ["#111111", "#222222", "#333333", "#444444"], away: [] })).toEqual({ error: "opponentColours" });
    expect(await setOpponentKits(env.DB, "opp", { home: ["#12345"], away: [] })).toEqual({ error: "opponentColours" });
    expect(await setOpponentKits(env.DB, "nope", { home: [], away: [] })).toEqual({ error: "opponentNotFound" });
  });
});

describe("/admin/opponents", () => {
  it("saves the name and the colours together, and refuses a bad name without touching the colours", async () => {
    await db.insert(opponents).values({ id: "opp", name: "Libre" });
    const save = (name: string, kitHome: string[]) =>
      call(adminOpponentsAction, "/admin/opponents", "boss@example.org", {}, { intent: "save", id: "opp", name, kitHome });
    await save("Rivaux FC", ["#111111"]);
    expect((await listOpponents(env.DB))[0]).toMatchObject({ name: "Rivaux FC", kitHome: ["#111111"] });
    expect(await save(" ", ["#222222"])).toEqual({ error: "opponentName" });
    expect((await listOpponents(env.DB))[0]).toMatchObject({ name: "Rivaux FC", kitHome: ["#111111"] });
  });

  it("archives, unarchives, and refuses to delete an Opponent that has Fixtures", async () => {
    await createFixture(env.DB, "t7", base);
    const [o] = await db.select().from(opponents);
    const run = (intent: string) => call(adminOpponentsAction, "/admin/opponents", "boss@example.org", {}, { intent, id: o.id });
    await run("archive");
    expect((await listOpponents(env.DB)).map((x) => x.id)).toEqual([]);
    expect((await listOpponents(env.DB, true)).map((x) => x.id)).toEqual([o.id]);
    await run("unarchive");
    expect((await listOpponents(env.DB)).map((x) => x.id)).toEqual([o.id]);
    expect(await run("delete")).toEqual({ error: "opponentHasFixtures" });
    expect(await db.select().from(opponents)).toHaveLength(1);
  });
});

describe("Access", () => {
  const form = { date: "2026-10-04", kickoff: "10:30", newOpponent: "X", fieldId: "home", status: "scheduled" };

  it("lets only Admins edit Fixtures and Opponents", async () => {
    for (const email of ["adh@example.org", "cap@example.org"]) {
      const denied = (await call(adminFixtureAction, "/admin/teams/t7/fixtures/new", email, { teamId: "t7" }, form)) as Response;
      expect(denied.status).toBe(403);
      const denied2 = (await call(adminOpponentsAction, "/admin/opponents", email, {}, { intent: "delete", id: "x" })) as Response;
      expect(denied2.status).toBe(403);
    }
    expect(await db.select().from(fixtures)).toHaveLength(0);
    const ok = (await call(adminFixtureAction, "/admin/teams/t7/fixtures/new", "boss@example.org", { teamId: "t7" }, form)) as Response;
    expect(ok.status).toBe(302);
    expect(await db.select().from(fixtures)).toHaveLength(1);
  });

  it("makes a new Fixture scheduled and without a score, whatever the form sends", async () => {
    const res = (await call(adminFixtureAction, "/admin/teams/t7/fixtures/new", "boss@example.org", { teamId: "t7" }, {
      ...form,
      status: "cancelled",
      ourScore: "3",
      theirScore: "1",
    })) as Response;
    expect(res.status).toBe(302);
    expect(await db.select().from(fixtures)).toMatchObject([{ status: "scheduled", ourScore: null, theirScore: null }]);
  });

  it("edits status, note and score of a Fixture and keeps the new Opponent made on the spot", async () => {
    const { id } = (await createFixture(env.DB, "t7", base)) as { id: string };
    const edit = { ...form, newOpponent: "Les Nouveaux", status: "postponed", note: "à jouer en mars", ourScore: "2", theirScore: "0" };
    const res = (await call(adminFixtureAction, `/admin/fixtures/${id}`, "boss@example.org", { id }, edit)) as Response;
    expect(res.status).toBe(302);
    expect(await db.select().from(fixtures).where(eq(fixtures.id, id))).toMatchObject([{ status: "postponed", note: "à jouer en mars", ourScore: 2, theirScore: 0 }]);
    expect((await db.select().from(opponents)).map((o) => o.name).sort()).toEqual(["FC Rivaux", "Les Nouveaux"]);
    const data = (await call(adminFixtureLoader, `/admin/fixtures/${id}`, "boss@example.org", { id })) as { team: { name: string } };
    expect(data.team.name).toBe("Condors");
  });

  it("shows Fixtures and scores to Adherents on the Team page", async () => {
    await createFixture(env.DB, "t7", { ...base, ourScore: "2", theirScore: "2" });
    const data = (await call(teamLoader, "/teams/t7", "adh@example.org", { id: "t7" })) as { fixtures: { opponent: string; ourScore: number }[] };
    expect(data.fixtures).toMatchObject([{ opponent: "FC Rivaux", ourScore: 2 }]);
    const five = (await call(teamLoader, "/teams/t5", "adh@example.org", { id: "t5" })) as { fixtures: unknown[] };
    expect(five.fixtures).toEqual([]);
  });
});

describe("Opponent page and archive", () => {
  it("groups the Fixtures against an Opponent by Season, newest first, for Adherents only", async () => {
    await db.insert(seasons).values({ id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
    await db.insert(teams).values({ id: "old7", seasonId: "2025-26", name: "Condors", format: "seven" });
    await createFixture(env.DB, "t7", base);
    const [o] = await db.select().from(opponents);
    await createFixture(env.DB, "old7", { ...base, date: "2025-10-05", opponentId: o.id, newOpponent: "" });
    await createFixture(env.DB, "t7", { ...base, newOpponent: "Autres" });
    const data = (await call(opponentLoader, `/opponents/${o.id}`, "adh@example.org", { id: o.id })) as {
      opponent: { name: string };
      seasons: { name: string; fixtures: { date: string }[] }[];
    };
    expect(data.opponent.name).toBe("FC Rivaux");
    expect(data.seasons.map((s) => [s.name, s.fixtures.map((f) => f.date)])).toEqual([
      ["2026-27", ["2026-10-04"]],
      ["2025-26", ["2025-10-05"]],
    ]);
    expect(await getOpponentPage(env.DB, "nope")).toBeNull();
    expect(((await call(opponentLoader, "/opponents/x", null, { id: o.id })) as Response).status).toBe(302);
  });

  it("counts the record from scored Fixtures only, and carries the group of each Season", async () => {
    await createFixture(env.DB, "t7", { ...base, ourScore: "3", theirScore: "1" });
    const [o] = await db.select().from(opponents);
    const again = { ...base, opponentId: o.id, newOpponent: "" };
    await createFixture(env.DB, "t7", { ...again, date: "2026-10-11", ourScore: "2", theirScore: "2" });
    await createFixture(env.DB, "t7", { ...again, date: "2026-10-18", ourScore: "0", theirScore: "4" });
    await createFixture(env.DB, "t7", { ...again, date: "2026-10-25", status: "postponed", note: "plus tard" });
    await createFixture(env.DB, "t7", { ...again, date: "2026-11-01" });
    expect(await setOpponentGroup(env.DB, o.id, "2026-27", " B ")).toEqual({});
    expect(await setOpponentGroup(env.DB, o.id, "2026-27", "C")).toEqual({});
    expect(await setOpponentGroup(env.DB, o.id, "nope", "A")).toEqual({ error: "opponentSeason" });
    expect(await setOpponentGroup(env.DB, "nope", "2026-27", "A")).toEqual({ error: "opponentNotFound" });
    expect(await setOpponentGroup(env.DB, o.id, "2026-27", "ABCD")).toEqual({ error: "opponentGroup" });
    const page = (await getOpponentPage(env.DB, o.id))!;
    expect(page.record).toEqual({ played: 3, wins: 1, draws: 1, losses: 1 });
    expect(page.seasons.map((s) => [s.group, s.fixtures.length])).toEqual([["C", 5]]);
    expect(await setOpponentGroup(env.DB, o.id, "2026-27", "")).toEqual({});
    expect((await getOpponentPage(env.DB, o.id))!.seasons[0].group).toBeNull();
  });

  it("archives and unarchives an Opponent: hidden from lists and the picker, page and Fixtures stay", async () => {
    await createFixture(env.DB, "t7", base);
    const [o] = await db.select().from(opponents);
    expect(await setOpponentArchived(env.DB, "nope", true)).toEqual({ error: "opponentNotFound" });
    expect(await setOpponentArchived(env.DB, o.id, true)).toEqual({});
    expect(await listOpponents(env.DB)).toEqual([]);
    expect(await listOpponents(env.DB, true)).toMatchObject([{ name: "FC Rivaux", archived: true }]);
    const pick = (await call(adminFixtureLoader, "/admin/teams/t7/fixtures/new", "boss@example.org", { teamId: "t7" })) as { opponents: unknown[] };
    expect(pick.opponents).toEqual([]);
    const page = (await call(opponentLoader, `/opponents/${o.id}`, "adh@example.org", { id: o.id })) as {
      opponent: { archived: boolean };
      seasons: { fixtures: unknown[] }[];
      isAdmin: boolean;
    };
    expect(page).toMatchObject({ opponent: { archived: true }, isAdmin: false });
    expect(page.seasons[0].fixtures).toHaveLength(1);
    expect(await setOpponentArchived(env.DB, o.id, false)).toEqual({});
    expect(await listOpponents(env.DB)).toHaveLength(1);
  });

  it("lets only Admins archive and unarchive", async () => {
    await createFixture(env.DB, "t7", base);
    const [o] = await db.select().from(opponents);
    for (const intent of ["archive", "unarchive"]) {
      expect(((await call(adminOpponentsAction, "/admin/opponents", "cap@example.org", {}, { intent, id: o.id })) as Response).status).toBe(403);
    }
    expect(((await call(opponentAction, `/opponents/${o.id}`, "cap@example.org", { id: o.id }, { intent: "unarchive" })) as Response).status).toBe(403);
    await call(adminOpponentsAction, "/admin/opponents", "boss@example.org", {}, { intent: "archive", id: o.id });
    expect((await db.select().from(opponents))[0].archived).toBe(true);
    await call(opponentAction, `/opponents/${o.id}`, "boss@example.org", { id: o.id }, { intent: "unarchive" });
    expect((await db.select().from(opponents))[0].archived).toBe(false);
  });
});

describe("Team iCal link", () => {
  const link = async (email: string, id = "t7") =>
    ((await call(teamLoader, `/teams/${id}`, email, { id })) as { calendarUrl: string | null }).calendarUrl;

  it("is shown to the Team's Captain and to Admins only, and stays the same", async () => {
    const url = await link("cap@example.org");
    expect(url).toMatch(/^https:\/\/example\.test\/calendar\/team\/[0-9a-f-]{36,}$/);
    expect(await link("boss@example.org")).toBe(url);
    expect(await link("cap@example.org")).toBe(url);
    expect(await link("adh@example.org")).toBeNull();
    expect(await link("cap@example.org", "t5")).toBeNull();
  });

  it("serves the Team's Fixtures, a postponed or cancelled one as such, to anyone with the link", async () => {
    const url = (await link("cap@example.org"))!;
    const token = url.split("/").at(-1)!;
    await createFixture(env.DB, "t7", base);
    await createFixture(env.DB, "t7", { ...base, date: "2026-10-11", status: "cancelled" });
    await createFixture(env.DB, "t7", { ...base, date: "2026-10-18", status: "postponed", note: "à jouer plus tard" });
    await createFixture(env.DB, "t5", base).catch(() => null);
    const res = (await call(teamFeedLoader, `/calendar/team/${token}`, null, { token })) as Response;
    expect(res.headers.get("content-type")).toContain("text/calendar");
    const ics = await res.text();
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("SUMMARY:Condors contre FC Rivaux");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("STATUS:TENTATIVE");
    expect(ics).toContain("reporté");
    expect(ics).toContain("annulé");
    expect(ics).toContain("à jouer plus tard");
    expect(ics).toContain("LOCATION:Stade Nord\\, 1 rue du Stade");
  });

  it("gives nothing for an unknown link", async () => {
    expect(await getTeamFeed(env.DB, "nope")).toBeNull();
    expect(((await call(teamFeedLoader, "/calendar/team/nope", null, { token: "nope" })) as Response).status).toBe(404);
  });
});
