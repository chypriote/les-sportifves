import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { memberships, people, seasons, session, teamPlayers, teams, user, verification } from "../app/db/schema";
import { loader as adherentsLoader } from "../app/routes/adherents";
import { action as adminTeamAction } from "../app/routes/admin-team";
import { action as adminTeamsAction, loader as adminTeamsLoader } from "../app/routes/admin-teams";
import { loader as teamLoader } from "../app/routes/team";
import { loader as teamsLoader } from "../app/routes/teams";
import { createTeam, getAdminTeam, listTeams, saveTeam, removeTeam, navAccess, renameTeam, roleLabel, setCaptain, setPlayers, setSecondCaptain, setTeamKits } from "../app/teams.server";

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

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [teamPlayers, teams, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
  ]);
  const person = (id: string, last: string) => ({ id, firstName: id, surname: last, email: `${id}@example.org`, phone: `06 00 00 ${id.length}${id.length} 99` });
  await db.insert(people).values([
    { ...person("cap5a", "Alpha"), phone: "0611111111" },
    { ...person("cap5b", "Bravo"), phone: "0622222222" },
    { ...person("cap7", "Seven"), phone: "0677777777" },
    { ...person("p5a", "One"), phone: "0633333333" },
    { ...person("p5b", "Two"), phone: "0644444444" },
    { ...person("p7", "Three"), phone: "0655555555" },
    { ...person("free", "Lance"), phone: "0699999999" },
    { id: "outsider", firstName: "Out", surname: "Sider", email: "outsider@example.org", phone: "0688888888" },
    { id: "boss", firstName: "Boss", surname: "Bureau", email: "boss@example.org", isAdmin: true },
  ]);
  await db.insert(memberships).values(
    ["cap5a", "cap5b", "cap7", "p5a", "p5b", "p7", "free"].map((id) => ({ id: `m-${id}`, personId: id, seasonId: "2026-27" })),
  );
  await db.insert(memberships).values({ id: "m-old", personId: "outsider", seasonId: "2025-26" });
  await db.insert(teams).values([
    { id: "t5a", seasonId: "2026-27", name: "Aigles", format: "five", captainId: "cap5a" },
    { id: "t5b", seasonId: "2026-27", name: "Bisons", format: "five", captainId: "cap5b" },
    { id: "t7", seasonId: "2026-27", name: "Condors", format: "seven", captainId: "cap7" },
  ]);
  await db.insert(teamPlayers).values([
    { teamId: "t5a", personId: "p5a" },
    { teamId: "t5b", personId: "p5b" },
    { teamId: "t7", personId: "p7" },
  ]);
});

describe("Team management", () => {
  it("creates, renames and removes a Team", async () => {
    const created = await createTeam(env.DB, { name: "  Dauphins ", format: "five" });
    const id = (created as { id: string }).id;
    expect((await db.select().from(teams)).find((t) => t.id === id)).toMatchObject({ name: "Dauphins", format: "five", seasonId: "2026-27", captainId: null });
    expect(await renameTeam(env.DB, id, "Orques")).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === id)?.name).toBe("Orques");
    await setPlayers(env.DB, id, ["free"]);
    await removeTeam(env.DB, id);
    expect((await db.select().from(teams)).some((t) => t.id === id)).toBe(false);
    expect((await db.select().from(teamPlayers)).some((p) => p.teamId === id)).toBe(false);
  });

  it("refuses a Team with no name or an unknown Format", async () => {
    expect(await createTeam(env.DB, { name: " ", format: "five" })).toEqual({ error: "teamName" });
    expect(await createTeam(env.DB, { name: "X", format: "nine" })).toEqual({ error: "teamFormat" });
    expect(await renameTeam(env.DB, "t7", "")).toEqual({ error: "teamName" });
  });

  it("stores one colour for a 5-a-side Team, and a home and an away kit of 1 to 3 colours for a 7-a-side Team", async () => {
    expect((await listTeams(env.DB, "2026-10-01")).find((t) => t.id === "t5a")).toMatchObject({ kitHome: null, kitAway: null });
    expect(await setTeamKits(env.DB, "t5a", { home: ["#D64545"], away: [] })).toEqual({});
    expect(await setTeamKits(env.DB, "t7", { home: ["#3BAA74", "#ffffff"], away: ["#1b2a41", "#f2c94c", "#ffffff"] })).toEqual({});
    const list = await listTeams(env.DB, "2026-10-01");
    expect(list.find((t) => t.id === "t5a")).toMatchObject({ kitHome: ["#d64545"], kitAway: null });
    expect(list.find((t) => t.id === "t7")).toMatchObject({ kitHome: ["#3baa74", "#ffffff"], kitAway: ["#1b2a41", "#f2c94c", "#ffffff"] });
    expect(await setTeamKits(env.DB, "t7", { home: [], away: [] })).toEqual({});
    expect((await listTeams(env.DB, "2026-10-01")).find((t) => t.id === "t7")).toMatchObject({ kitHome: null, kitAway: null });
  });

  it("refuses colours that do not fit the Format or are not colours", async () => {
    expect(await setTeamKits(env.DB, "t5a", { home: ["#d64545", "#ffffff"], away: [] })).toEqual({ error: "teamColours" });
    expect(await setTeamKits(env.DB, "t5a", { home: ["#d64545"], away: ["#ffffff"] })).toEqual({ error: "teamColours" });
    expect(await setTeamKits(env.DB, "t7", { home: ["#111111", "#222222", "#333333", "#444444"], away: [] })).toEqual({ error: "teamColours" });
    expect(await setTeamKits(env.DB, "t7", { home: ["red"], away: [] })).toEqual({ error: "teamColours" });
    expect(await setTeamKits(env.DB, "nope", { home: [], away: [] })).toEqual({ error: "teamNotFound" });
    expect((await listTeams(env.DB, "2026-10-01")).find((t) => t.id === "t7")).toMatchObject({ kitHome: null, kitAway: null });
  });

  it("needs a Membership for the Season to be Captain or player", async () => {
    expect(await setCaptain(env.DB, "t7", "outsider")).toEqual({ error: "captainNoMembership" });
    expect(await setCaptain(env.DB, "t7", "free")).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === "t7")?.captainId).toBe("free");
    expect(await setPlayers(env.DB, "t7", ["p7", "outsider"])).toEqual({ error: "playerNoMembership" });
    expect(await setPlayers(env.DB, "t7", ["p7", "free", "free"])).toEqual({});
    expect((await db.select().from(teamPlayers)).filter((p) => p.teamId === "t7").map((p) => p.personId).sort()).toEqual(["free", "p7"]);
  });

  it("is for Admins only", async () => {
    expect(((await call(adminTeamsLoader, "/admin/teams", null)) as Response).status).toBe(302);
    expect(((await call(adminTeamsLoader, "/admin/teams", "p5a@example.org")) as Response).status).toBe(403);
    const denied = (await call(adminTeamsAction, "/admin/teams", "cap5a@example.org", {}, { name: "Hack", format: "five" })) as Response;
    expect(denied.status).toBe(403);
    const denied2 = (await call(adminTeamAction, "/admin/teams/t7", "cap7@example.org", { id: "t7" }, { intent: "remove" })) as Response;
    expect(denied2.status).toBe(403);
    expect(await db.select().from(teams)).toHaveLength(3);
    const data = (await call(adminTeamsLoader, "/admin/teams", "boss@example.org")) as { teams: unknown[] };
    expect(data.teams).toHaveLength(3);
    const created = (await call(adminTeamsAction, "/admin/teams", "boss@example.org", {}, { name: "Nouveaux", format: "seven" })) as Response;
    expect(created.status).toBe(302);
    expect(await db.select().from(teams)).toHaveLength(4);
    const coloured = (await call(adminTeamsAction, "/admin/teams", "boss@example.org", {}, { name: "Colorés", format: "seven", kitHome: ["#112233", "#ffffff"], kitAway: ["#445566"] })) as Response;
    expect(coloured.status).toBe(302);
    expect((await db.select().from(teams)).find((t) => t.name === "Colorés")).toMatchObject({ kitHome: ["#112233", "#ffffff"], kitAway: ["#445566"] });
    await call(adminTeamAction, "/admin/teams/t5a", "boss@example.org", { id: "t5a" }, { intent: "kits", kitHome: ["#d64545"] });
    expect((await db.select().from(teams)).find((t) => t.id === "t5a")?.kitHome).toEqual(["#d64545"]);
  });

  it("saves name, colours, players and Captains of a Team in one step", async () => {
    const input = { name: " Condors bleus ", kitHome: ["#112233"], kitAway: [], playerIds: ["cap7", "p7", "free"], captainIds: ["cap7", "free"] };
    expect(await saveTeam(env.DB, "t7", input)).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === "t7")).toMatchObject({ name: "Condors bleus", kitHome: ["#112233"], kitAway: null, captainId: "cap7", captain2Id: "free" });
    expect((await db.select().from(teamPlayers)).filter((p) => p.teamId === "t7").map((p) => p.personId).sort()).toEqual(["cap7", "free", "p7"]);
    const page = await getAdminTeam(env.DB, "t7");
    expect(page).toMatchObject({ seasonName: "2026-27", captainIds: ["cap7", "free"] });
    expect(page?.playerIds.sort()).toEqual(["cap7", "free", "p7"]);
    expect(page?.members.find((m) => m.id === "p5a")).toMatchObject({ phone: "0633333333", otherTeams: ["Aigles"] });
  });

  it("refuses a save that breaks a rule, and writes nothing", async () => {
    const ok = { name: "Aigles", kitHome: [], kitAway: [], playerIds: ["p5a", "free"], captainIds: ["free"] };
    expect(await saveTeam(env.DB, "t5a", { ...ok, captainIds: ["p5a", "free"] })).toEqual({ error: "captainFull" });
    expect(await saveTeam(env.DB, "t7", { ...ok, captainIds: ["p7", "free", "cap7"] })).toEqual({ error: "captainFull" });
    expect(await saveTeam(env.DB, "t5a", { ...ok, name: " " })).toEqual({ error: "teamName" });
    expect(await saveTeam(env.DB, "t5a", { ...ok, kitHome: ["red"] })).toEqual({ error: "teamColours" });
    expect(await saveTeam(env.DB, "t5a", { ...ok, playerIds: ["p5a", "outsider"] })).toEqual({ error: "playerNoMembership" });
    expect(await saveTeam(env.DB, "nope", ok)).toEqual({ error: "teamNotFound" });
    expect((await db.select().from(teamPlayers)).filter((p) => p.teamId === "t5a").map((p) => p.personId)).toEqual(["p5a"]);
    expect((await db.select().from(teams)).find((t) => t.id === "t5a")).toMatchObject({ name: "Aigles", captainId: "cap5a" });
  });

  it("saves through the Admin action and refuses other people", async () => {
    const form = { intent: "save", name: "Aigles d'or", playerId: ["p5a", "free"], captainId: ["free"] };
    expect(((await call(adminTeamAction, "/admin/teams/t5a", "cap5a@example.org", { id: "t5a" }, form)) as Response).status).toBe(403);
    expect(await call(adminTeamAction, "/admin/teams/t5a", "boss@example.org", { id: "t5a" }, form)).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === "t5a")).toMatchObject({ name: "Aigles d'or", captainId: "free" });
  });
});

describe("Teams for Adherents", () => {
  it("shows all Teams of the current Season with their players in short form", async () => {
    const data = (await call(teamsLoader, "/teams", "free@example.org")) as { teams: { name: string; captain: { name: string }; players: { name: string }[] }[] };
    expect(data.teams.map((t) => t.name)).toEqual(["Aigles", "Bisons", "Condors"]);
    expect(data.teams[0].captain.name).toBe("cap5a A.");
    expect(data.teams[0].players.map((p) => p.name)).toEqual(["p5a O."]);
    const json = JSON.stringify(data);
    for (const secret of ["0611111111", "0633333333", "Alpha", "p5a@example.org"]) expect(json).not.toContain(secret);
  });

  it("gives the colours of each Team, null while a Team has none", async () => {
    await setTeamKits(env.DB, "t7", { home: ["#3baa74", "#ffffff"], away: ["#1b2a41"] });
    const data = (await call(teamsLoader, "/teams", "free@example.org")) as { teams: { id: string; format: string; kitHome: string[] | null; kitAway: string[] | null }[] };
    expect(data.teams.find((t) => t.id === "t7")).toMatchObject({ format: "seven", kitHome: ["#3baa74", "#ffffff"], kitAway: ["#1b2a41"] });
    expect(data.teams.find((t) => t.id === "t5a")).toMatchObject({ format: "five", kitHome: null, kitAway: null });
  });

  it("turns away Visitors", async () => {
    expect(((await call(teamsLoader, "/teams", null)) as Response).status).toBe(302);
    expect(((await call(teamsLoader, "/teams", "outsider@example.org")) as Response).status).toBe(403);
    expect(((await call(teamLoader, "/teams/t5a", "outsider@example.org", { id: "t5a" })) as Response).status).toBe(403);
  });

  it("has a page per Team, and a 404 for an unknown Team", async () => {
    const page = (await call(teamLoader, "/teams/t7", "free@example.org", { id: "t7" })) as { name: string; format: string; players: { name: string }[] };
    expect(page).toMatchObject({ name: "Condors", format: "seven" });
    expect(page.players.map((p) => p.name)).toEqual(["p7 T."]);
    expect(((await call(teamLoader, "/teams/nope", "free@example.org", { id: "nope" })) as Response).status).toBe(404);
  });

  it("shows phones and the iCal link on a 7-a-side Team page only to its Captain and Admins", async () => {
    type Page = { captain: { phone: string | null }; players: { phone: string | null }[]; calendarUrl: string | null; season: string };
    const page = async (email: string) => (await call(teamLoader, "/teams/t7", email, { id: "t7" })) as Page;
    for (const email of ["cap7@example.org", "boss@example.org"]) {
      const p = await page(email);
      expect([p.captain.phone, p.players[0].phone]).toEqual(["0677777777", "0655555555"]);
      expect(p.calendarUrl).toContain("/calendar/team/");
    }
    for (const email of ["free@example.org", "p7@example.org", "cap5a@example.org"]) {
      const p = await page(email);
      expect([p.captain.phone, p.players[0].phone]).toEqual([null, null]);
      expect(p.calendarUrl).toBeNull();
    }
    expect((await page("free@example.org")).season).toBe("2026-27");
  });

  it("shows each Adherent's current Team in the Adherent list", async () => {
    const data = (await call(adherentsLoader, "/adherents", "free@example.org")) as { rows: { id: string; teams: string[] }[] };
    const teamsOf = (id: string) => data.rows.find((r) => r.id === id)?.teams;
    expect(teamsOf("p5a")).toEqual(["Aigles"]);
    expect(teamsOf("cap7")).toEqual(["Condors"]);
    expect(teamsOf("free")).toEqual([]);
    const admin = (await call(adherentsLoader, "/adherents", "boss@example.org")) as { rows: { id: string; teams: string[] }[] };
    expect(admin.rows.find((r) => r.id === "p5b")?.teams).toEqual(["Bisons"]);
  });
});

describe("Captain phone rule", () => {
  const phonesIn = (data: { rows: { id: string; phone: string | null }[] }) =>
    data.rows.filter((r) => r.phone).map((r) => r.id).sort();

  it("gives a 5-a-side Captain the other 5-a-side Captains and the players of their own Team, and nobody else", async () => {
    const data = (await call(adherentsLoader, "/adherents", "cap5a@example.org")) as { rows: { id: string; phone: string | null }[] };
    expect(phonesIn(data)).toEqual(["cap5b", "p5a"]);
    expect(data.rows.find((r) => r.id === "cap5b")?.phone).toBe("0622222222");
    expect(data.rows.find((r) => r.id === "p5a")?.phone).toBe("0633333333");
    const json = JSON.stringify(data);
    for (const secret of ["0644444444", "0677777777", "0655555555", "0699999999"]) expect(json).not.toContain(secret);
  });

  it("gives a plain Adherent and a 7-a-side Captain no full phone", async () => {
    for (const email of ["free@example.org", "p5a@example.org", "cap7@example.org"]) {
      const data = (await call(adherentsLoader, "/adherents", email)) as { rows: { phone: string | null }[] };
      expect(JSON.stringify(data)).not.toMatch(/0[67]\d{8}/);
      expect(data.rows.every((r) => r.phone === null)).toBe(true);
    }
  });

  it("shows the same numbers on the Team pages", async () => {
    const own = (await call(teamLoader, "/teams/t5a", "cap5a@example.org", { id: "t5a" })) as { captain: { phone: string | null }; players: { phone: string | null }[] };
    expect(own.players.map((p) => p.phone)).toEqual(["0633333333"]);
    const other = (await call(teamLoader, "/teams/t5b", "cap5a@example.org", { id: "t5b" })) as { captain: { phone: string | null }; players: { phone: string | null }[] };
    expect(other.captain.phone).toBe("0622222222");
    expect(other.players.map((p) => p.phone)).toEqual([null]);
    const seven = (await call(teamLoader, "/teams/t7", "cap5a@example.org", { id: "t7" })) as { captain: { phone: string | null }; players: { phone: string | null }[] };
    expect(JSON.stringify(seven)).not.toMatch(/0[67]\d{8}/);
    const plain = (await call(teamLoader, "/teams/t5a", "free@example.org", { id: "t5a" })) as unknown;
    expect(JSON.stringify(plain)).not.toMatch(/0[67]\d{8}/);
  });

  it("follows the Captain assignment and ignores other Seasons and Formats", async () => {
    await setCaptain(env.DB, "t5a", "free");
    const before = (await call(adherentsLoader, "/adherents", "cap5a@example.org")) as { rows: { phone: string | null }[] };
    expect(before.rows.every((r) => r.phone === null)).toBe(true);
    const after = (await call(adherentsLoader, "/adherents", "free@example.org")) as { rows: { id: string; phone: string | null }[] };
    expect(phonesIn(after)).toEqual(["cap5b", "p5a"]);
    await db.update(teams).set({ seasonId: "2025-26" }).where(eq(teams.id, "t5a"));
    const old = (await call(adherentsLoader, "/adherents", "free@example.org")) as { rows: { phone: string | null }[] };
    expect(old.rows.every((r) => r.phone === null)).toBe(true);
  });
});

describe("sidebar links", () => {
  it("gives each person the links they have access to", async () => {
    expect(await navAccess(env.DB, "boss", true)).toEqual({ licences: false, calendarFive: true, calendarSeven: true });
    expect(await navAccess(env.DB, "cap5a", false)).toEqual({ licences: false, calendarFive: true, calendarSeven: false });
    expect(await navAccess(env.DB, "cap7", false)).toEqual({ licences: true, calendarFive: false, calendarSeven: true });
    expect(await navAccess(env.DB, "p5a", false)).toEqual({ licences: false, calendarFive: true, calendarSeven: false });
    expect(await navAccess(env.DB, "free", false)).toEqual({ licences: false, calendarFive: false, calendarSeven: false });
  });
});

describe("navbar role label", () => {
  it("gives each case the right label", async () => {
    expect(await roleLabel(env.DB, "boss", true)).toEqual({ kind: "admin" });
    expect(await roleLabel(env.DB, "cap5a", false)).toEqual({ kind: "captain", teams: [{ format: "five", name: "Aigles" }] });
    expect(await roleLabel(env.DB, "cap7", false)).toEqual({ kind: "captain", teams: [{ format: "seven", name: "Condors" }] });
    expect(await roleLabel(env.DB, "p5a", false)).toBeNull();
    expect(await roleLabel(env.DB, "free", false)).toEqual({ kind: "free" });
  });

  it("lists both formats for a Captain of a 5 and a 7 Team", async () => {
    await db.update(teams).set({ captainId: "cap5a" }).where(eq(teams.id, "t7"));
    expect(await roleLabel(env.DB, "cap5a", false)).toEqual({
      kind: "captain",
      teams: [{ format: "five", name: "Aigles" }, { format: "seven", name: "Condors" }],
    });
  });
});

describe("second Captain", () => {
  it("lets a 7-a-side Team have two Captains and a 5-a-side Team one", async () => {
    expect(await setSecondCaptain(env.DB, "t7", "p7")).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === "t7")).toMatchObject({ captainId: "cap7", captain2Id: "p7" });
    expect(await setSecondCaptain(env.DB, "t5a", "p5a")).toEqual({ error: "captainFive" });
    expect(await setSecondCaptain(env.DB, "t7", "cap7")).toEqual({ error: "captainSame" });
    expect(await setSecondCaptain(env.DB, "t7", "outsider")).toEqual({ error: "captainNoMembership" });
    expect(await setCaptain(env.DB, "t7", "p7")).toEqual({ error: "captainSame" });
    expect(await setSecondCaptain(env.DB, "t7", null)).toEqual({});
    expect((await db.select().from(teams)).find((t) => t.id === "t7")?.captain2Id).toBeNull();
  });

  it("gives the second Captain the Captain rights and shows both Captains", async () => {
    await setSecondCaptain(env.DB, "t7", "p7");
    expect((await navAccess(env.DB, "p7", false)).licences).toBe(true);
    expect(await roleLabel(env.DB, "p7", false)).toEqual({ kind: "captain", teams: [{ format: "seven", name: "Condors" }] });
    const data = (await call(teamsLoader, "/teams", "free@example.org")) as { teams: { name: string; captain: { name: string }; secondCaptain: { name: string } | null }[] };
    const condors = data.teams.find((x) => x.name === "Condors")!;
    expect([condors.captain.name, condors.secondCaptain?.name]).toEqual(["cap7 S.", "p7 T."]);
    expect(data.teams.find((x) => x.name === "Aigles")?.secondCaptain).toBeNull();
  });

  it("ends the Captain role when an Admin removes the Captain from the players", async () => {
    await setPlayers(env.DB, "t7", ["cap7", "p7"]);
    await setSecondCaptain(env.DB, "t7", "p7");
    await setPlayers(env.DB, "t7", ["cap7"]);
    expect((await db.select().from(teams)).find((t) => t.id === "t7")).toMatchObject({ captainId: "cap7", captain2Id: null });
    await setPlayers(env.DB, "t7", ["p7"]);
    expect((await db.select().from(teams)).find((t) => t.id === "t7")).toMatchObject({ captainId: null, captain2Id: null });
    expect((await navAccess(env.DB, "cap7", false)).licences).toBe(false);
  });
});

describe("Admin Teams list", () => {
  it("hides past Seasons by default, shows them on request, with Captains and player counts", async () => {
    await db.insert(teams).values({ id: "old", seasonId: "2025-26", name: "Anciens", format: "seven" });
    const hidden = (await call(adminTeamsLoader, "/admin/teams", "boss@example.org")) as { teams: { name: string }[] };
    expect(hidden.teams.map((t) => t.name)).toEqual(["Aigles", "Bisons", "Condors"]);
    const all = (await call(adminTeamsLoader, "/admin/teams?past=1", "boss@example.org")) as { teams: { name: string; past: boolean; captains: string[]; playerCount: number; format: string }[] };
    expect(all.teams.map((t) => t.name)).toEqual(["Aigles", "Anciens", "Bisons", "Condors"]);
    expect(all.teams.filter((t) => t.format === "seven").map((t) => t.name)).toEqual(["Anciens", "Condors"]);
    expect(all.teams.find((t) => t.name === "Anciens")).toMatchObject({ past: true, captains: [], playerCount: 0 });
    expect(all.teams.find((t) => t.name === "Condors")).toMatchObject({ past: false, captains: ["SEVEN cap7"], playerCount: 1 });
  });

  it("refuses a Team with no name and keeps the typed values", async () => {
    const before = (await db.select().from(teams)).length;
    const result = (await call(adminTeamsAction, "/admin/teams/new", "boss@example.org", {}, { name: " ", format: "seven", kitHome: ["#112233"] })) as { error: string; values: { format: string; kitHome: string[] } };
    expect(result.error).toBe("teamName");
    expect(result.values).toMatchObject({ format: "seven", kitHome: ["#112233"] });
    expect(await db.select().from(teams)).toHaveLength(before);
  });
});
