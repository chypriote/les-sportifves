import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { fields, fixtures, fsgtAliases, fsgtRests, fsgtTournaments, opponents, people, seasons, teams } from "../app/db/schema";
import { parseFsgtPage } from "../app/fsgt";
import { createFsgtTournament, getFsgtCalendar, updateFromFsgt, updateFsgtAlias, usualDate } from "../app/fsgt.server";
import { updateFixture, type FixtureInput } from "../app/fixtures.server";

const db = drizzle(env.DB);

const row = (date: string, home: [string, string], away: [string, string], last: string) => `
<table border="0" width="100%" id="AutoNumber1" cellspacing="0" cellpadding="0"><tr>
<td width="6%"><font>&nbsp;</font></td><td width="11%"><font> ${date} </font></td>
<td align="right"><span><a href="annuaire.php?e=${home[0]}">${home[1]}</a></span></td><td> / </td>
<td align="left"><span><a href="annuaire.php?e=${away[0]}">${away[1]}</a></span></td>
<td><font>${last}</font></td></tr></table>`;
const journee = (n: number) => `<div class="titrecalendrier">&nbsp;CHAMPIONNAT - JOURNEE N°${n}</div>`;

const RACING: [string, string] = ["14486", "RACING SPORTIF.VE.S"];
const MARDI: [string, string] = ["15061", "FC MARDI MIXTE"];
const PANAM: [string, string] = ["15127", "PANAMPRIDE FC MIXTE"];
const EXEMPT: [string, string] = ["999", "EXEMPT"];

const page = (score: string) =>
  `<strong>FOOT A 7 - JEUDI - Mixte Réel - Groupe A</strong>` +
  journee(1) +
  row("08/10/2026", RACING, EXEMPT, "EXEMPT") +
  row("08/10/2026", PANAM, MARDI, "<B>3 - 1</B>") +
  journee(2) +
  row("15/10/2026", MARDI, RACING, score) +
  journee(3) +
  row("22/10/2026", RACING, PANAM, "Choisy n°1 A - 21h00 - Paris 12");

const archive = `<strong>FOOT A 7 - JEUDI - MIXTE REEL HIVER - GROUPE A</strong>` +
  journee(1) +
  `<table id="AutoNumber1"><tr><td></td><td>09-10-2025</td><td><span> RACING SPORTIF.VE.S </span></td><td>/</td><td><span> US PARIS XI </span></td><td><B> 0F - 5 </B></td></tr></table>` +
  `<table id="AutoNumber1"><tr><td></td><td>09-10-2025</td><td><span> EXEMPT </span></td><td>/</td><td><span> OLYMPIQUE </span></td><td>EXEMPT</td></tr></table>`;

describe("parseFsgtPage", () => {
  it("reads games, rests, scores, forfeits, times and Fields", () => {
    const p = parseFsgtPage(page("<B>5 - 0F</B>"))!;
    expect(p.title).toBe("FOOT A 7 - JEUDI - Mixte Réel - Groupe A");
    expect(p.lines[0]).toMatchObject({ kind: "rest", journee: 1, date: "2026-10-08", team: { id: "14486", name: "RACING SPORTIF.VE.S" } });
    expect(p.lines[1]).toMatchObject({ kind: "game", score: { home: 3, away: 1 }, forfeit: null });
    expect(p.lines[2]).toMatchObject({ kind: "game", journee: 2, score: { home: 5, away: 0 }, forfeit: "away" });
    expect(p.lines[3]).toMatchObject({ time: "21:00", fieldName: "Choisy n°1 A", fieldAddress: "Paris 12", score: null });
  });

  it("reads the archive page: names only, dates with dashes, forfeit on the left", () => {
    const p = parseFsgtPage(archive)!;
    expect(p.lines[0]).toMatchObject({ kind: "game", date: "2025-10-09", home: { id: null, name: "RACING SPORTIF.VE.S" }, score: { home: 0, away: 5 }, forfeit: "home" });
    expect(p.lines[1]).toMatchObject({ kind: "rest", team: { name: "OLYMPIQUE" } });
  });

  it("gives null for a page with no game", () => {
    expect(parseFsgtPage("<html>nothing</html>")).toBeNull();
  });

  it("reads Field names with an en dash and with no minutes", () => {
    const p = parseFsgtPage(journee(1) + row("05/01/2027", PANAM, MARDI, "La Courneuve - n°2B - 20h - 93 La Courneuve") + row("05/01/2027", MARDI, PANAM, "Porte d Auteuil A – 21h30"))!;
    expect(p.lines[0]).toMatchObject({ time: "20:00", fieldName: "La Courneuve - n°2B" });
    expect(p.lines[1]).toMatchObject({ time: "21:30", fieldName: "Porte d Auteuil A" });
  });
});

describe("usualDate", () => {
  it("takes the most common date, the earliest on a tie", () => {
    expect(usualDate(["2026-10-09", "2026-10-08", "2026-10-08"])).toBe("2026-10-08");
    expect(usualDate(["2026-10-09", "2026-10-08"])).toBe("2026-10-08");
  });
});

let html = page("<B>5 - 7</B>");
const fetchPage = async () => html;

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [fsgtRests, fixtures, fsgtAliases, fsgtTournaments, opponents, teams, fields, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
  ]);
  await db.insert(people).values({ id: "adh", firstName: "Ada", surname: "Adh", email: "adh@example.org" });
  await db.insert(teams).values({ id: "racing", seasonId: "2026-27", name: "Racing Sportif.ve.s", format: "seven", captainId: "adh" });
  html = page("<B>5 - 7</B>");
});

async function tournament(over: Partial<{ isPast: boolean; seasonId: string; isPublished: boolean }> = {}) {
  const made = await createFsgtTournament(env.DB, { fsgtGroup: "7842", label: "Hiver 2026-27 · Mixte Réel A", seasonId: "2026-27", isPast: false, isPublished: false, ...over });
  return (made as { id: string }).id;
}

describe("updateFromFsgt on a live page", () => {
  it("asks for our Team first, then the clubs and Fields, then imports our games", async () => {
    const id = await tournament();
    const first = await updateFromFsgt(env.DB, id, fetchPage);
    expect(first).toMatchObject({ status: "ask", defaultTeam: "skip" });
    if (!("teams" in first)) throw new Error("expected a question");
    expect(first.teams.map((x) => x.name)).toContain("RACING SPORTIF.VE.S");
    const racing = first.teams.find((x) => x.name === "RACING SPORTIF.VE.S")!;

    const second = await updateFromFsgt(env.DB, id, fetchPage, { teams: { [racing.key]: "team:racing" }, fields: {}, ticked: null });
    expect(second).toMatchObject({ status: "ask", defaultTeam: "new" });
    if (!("teams" in second)) throw new Error("expected a question");
    expect(second.teams.map((x) => x.name).sort()).toEqual(["FC MARDI MIXTE", "PANAMPRIDE FC MIXTE"]);
    expect(second.fields.map((x) => x.name)).toEqual(["Choisy n°1 A"]);

    const answers = { teams: Object.fromEntries(second.teams.map((x) => [x.key, "new"])), fields: Object.fromEntries(second.fields.map((x) => [x.key, "new"])), ticked: null };
    expect(await updateFromFsgt(env.DB, id, fetchPage, answers)).toEqual({ status: "done", games: 2 });

    const rows = await db.select().from(fixtures).orderBy(fixtures.date);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ teamId: "racing", date: "2026-10-15", journee: 2, isHome: false, ourScore: 7, theirScore: 5, kickoff: null, tournamentId: id });
    expect(rows[1]).toMatchObject({ date: "2026-10-22", journee: 3, isHome: true, kickoff: "21:00", ourScore: null });
    expect(rows[1].fieldId).not.toBeNull();
    expect(await db.select().from(fsgtRests)).toMatchObject([{ journee: 1, teamId: "racing", date: "2026-10-08" }]);
    const [t] = await db.select().from(fsgtTournaments);
    expect(t.updatedAt).not.toBeNull();
  });

  it("imports at once when every name is known, and keeps the status, the note and any score", async () => {
    const id = await tournament();
    const racing = { teams: {}, fields: {}, ticked: null };
    void racing;
    // Learn the names once.
    const q1 = (await updateFromFsgt(env.DB, id, fetchPage)) as { teams: { key: string; name: string }[] };
    const k = q1.teams.find((x) => x.name === "RACING SPORTIF.VE.S")!.key;
    const q2 = (await updateFromFsgt(env.DB, id, fetchPage, { teams: { [k]: "team:racing" }, fields: {}, ticked: null })) as { teams: { key: string }[]; fields: { key: string }[] };
    await updateFromFsgt(env.DB, id, fetchPage, { teams: Object.fromEntries(q2.teams.map((x) => [x.key, "new"])), fields: Object.fromEntries(q2.fields.map((x) => [x.key, "new"])), ticked: null });
    const [game] = await db.select().from(fixtures).where(eq(fixtures.journee, 2));
    await db.update(fixtures).set({ status: "postponed", note: "à rejouer" }).where(eq(fixtures.id, game.id));
    // FSGT now gives a forfeit result and a moved date.
    html = page("<B>5 - 0F</B>").replace("15/10/2026", "16/10/2026");
    expect(await updateFromFsgt(env.DB, id, fetchPage)).toEqual({ status: "done", games: 2 });
    const [after] = await db.select().from(fixtures).where(eq(fixtures.id, game.id));
    expect(after).toMatchObject({ date: "2026-10-16", status: "postponed", note: "à rejouer", ourScore: 0, theirScore: 5, forfeit: "us" });
    // A page with no score never clears the score.
    html = page("Reporté");
    await updateFromFsgt(env.DB, id, fetchPage);
    expect((await db.select().from(fixtures).where(eq(fixtures.id, game.id)))[0]).toMatchObject({ ourScore: 0, theirScore: 5 });
    expect(await db.select().from(fixtures)).toHaveLength(2);
  });

  it("joins a known name that has a new id without a question", async () => {
    const id = await tournament();
    await db.insert(fsgtAliases).values({ alias: "team:name:racing sportif.ve.s", name: "RACING SPORTIF.VE.S", fsgtId: null, kind: "team", recordId: "racing" });
    const out = await updateFromFsgt(env.DB, id, fetchPage);
    expect(out).toMatchObject({ status: "ask", defaultTeam: "new" });
    const [alias] = await db.select().from(fsgtAliases).where(eq(fsgtAliases.alias, "team:name:racing sportif.ve.s"));
    expect(alias.fsgtId).toBe("14486");
  });

  it("keeps old data and the date when the fetch fails or the page is unreadable", async () => {
    const id = await tournament();
    expect(await updateFromFsgt(env.DB, id, async () => Promise.reject(new Error("down")))).toEqual({ error: "fsgtFetch" });
    expect(await updateFromFsgt(env.DB, id, async () => "<html></html>")).toEqual({ error: "fsgtUnreadable" });
    expect(await db.select().from(fixtures)).toHaveLength(0);
    expect(await updateFromFsgt(env.DB, "nope", fetchPage)).toEqual({ error: "fsgtTournament" });
  });
});

describe("backfill of a past Tournament", () => {
  it("makes archived Teams for ticked names and archived Opponents for the others", async () => {
    const id = await tournament({ isPast: true, seasonId: "2025-26" });
    html = archive;
    const ask = await updateFromFsgt(env.DB, id, fetchPage);
    expect(ask).toMatchObject({ status: "ticks" });
    if (!("names" in ask)) throw new Error("expected ticks");
    expect(ask.names.map((n) => n.name)).toEqual(["RACING SPORTIF.VE.S", "US PARIS XI", "OLYMPIQUE"]);
    const out = await updateFromFsgt(env.DB, id, fetchPage, { teams: {}, fields: {}, ticked: [ask.names[0].key] });
    expect(out).toEqual({ status: "done", games: 1 });
    const past = await db.select().from(teams).where(eq(teams.archived, true));
    expect(past).toMatchObject([{ name: "RACING SPORTIF.VE.S", seasonId: "2025-26", format: "seven" }]);
    expect((await db.select().from(opponents)).map((o) => [o.name, o.archived]).sort()).toEqual([["OLYMPIQUE", true], ["US PARIS XI", true]]);
    const [f] = await db.select().from(fixtures);
    expect(f).toMatchObject({ date: "2025-10-09", ourScore: 0, theirScore: 5, forfeit: "us", kickoff: null, fieldId: null });
    // Run again: nothing is asked.
    expect(await updateFromFsgt(env.DB, id, fetchPage)).toEqual({ status: "done", games: 1 });
  });
});

describe("the calendar page data", () => {
  async function filled() {
    const id = await tournament();
    await db.insert(fsgtAliases).values([
      { alias: "team:name:racing sportif.ve.s", name: "RACING SPORTIF.VE.S", fsgtId: "14486", kind: "team", recordId: "racing" },
    ]);
    const q = (await updateFromFsgt(env.DB, id, fetchPage)) as { teams: { key: string }[]; fields: { key: string }[] };
    await updateFromFsgt(env.DB, id, fetchPage, { teams: Object.fromEntries(q.teams.map((x) => [x.key, "new"])), fields: Object.fromEntries(q.fields.map((x) => [x.key, "new"])), ticked: null });
    return id;
  }

  it("hides an unpublished Tournament from Adherents and shows it to Admins", async () => {
    const id = await filled();
    const asAdherent = await getFsgtCalendar(env.DB, { personId: "adh", isAdmin: false, tournamentId: id, teamId: null });
    expect(asAdherent.tournaments).toEqual([]);
    expect(asAdherent.selected).toBeNull();
    const asAdmin = await getFsgtCalendar(env.DB, { personId: "adh", isAdmin: true, tournamentId: null, teamId: null });
    expect(asAdmin.selected?.id).toBe(id);
    expect(asAdmin.journees.map((j) => j.journee)).toEqual([1, 2, 3]);
    expect(asAdmin.journees[0].rests).toEqual([{ teamId: "racing", teamName: "Racing Sportif.ve.s" }]);
    expect(asAdmin.journees[1].games[0]).toMatchObject({ teamName: "Racing Sportif.ve.s", opponentName: "FC MARDI MIXTE", isHome: false });
  });

  it("opens on a published Tournament that has a game of the viewer's Team, and filters by Team", async () => {
    const id = await filled();
    await drizzle(env.DB).update(fsgtTournaments).set({ isPublished: true }).where(eq(fsgtTournaments.id, id));
    const other = await tournament({ isPublished: true });
    const data = await getFsgtCalendar(env.DB, { personId: "adh", isAdmin: false, tournamentId: null, teamId: null });
    expect(data.selected?.id).toBe(id);
    expect(data.ownTeamIds).toEqual(["racing"]);
    expect(data.tournaments.map((x) => x.id).sort()).toEqual([id, other].sort());
    const empty = await getFsgtCalendar(env.DB, { personId: "adh", isAdmin: false, tournamentId: other, teamId: null });
    expect(empty.journees).toEqual([]);
    const filtered = await getFsgtCalendar(env.DB, { personId: "adh", isAdmin: false, tournamentId: id, teamId: "nobody" });
    expect(filtered.journees).toEqual([]);
  });

  it("stamps the Tournament when an Admin edits a Fixture", async () => {
    const id = await filled();
    await db.update(fsgtTournaments).set({ updatedAt: "2020-01-01T00:00:00.000Z" }).where(eq(fsgtTournaments.id, id));
    const [f] = await db.select().from(fixtures);
    const input: FixtureInput = { date: f.date, kickoff: "20:00", opponentId: f.opponentId, newOpponent: "", isHome: f.isHome, fieldId: (await db.select().from(fields))[0].id, newFieldName: "", newFieldAddress: "", status: "scheduled", note: "", ourScore: "", theirScore: "" };
    expect(await updateFixture(env.DB, f.id, input)).toEqual({});
    const [t] = await db.select().from(fsgtTournaments);
    expect(t.updatedAt! > "2021").toBe(true);
  });
});

describe("the relation table", () => {
  it("moves an alias to another record, and refuses a wrong kind", async () => {
    await db.insert(opponents).values({ id: "o1", name: "Les Clims" });
    await db.insert(fsgtAliases).values({ alias: "team:name:les clims", name: "LES CLIMS", fsgtId: "1", kind: "team", recordId: "racing" });
    expect(await updateFsgtAlias(env.DB, "team:name:les clims", "opp:o1")).toEqual({});
    expect((await db.select().from(fsgtAliases))[0]).toMatchObject({ kind: "opponent", recordId: "o1" });
    expect(await updateFsgtAlias(env.DB, "team:name:les clims", "field:x")).toEqual({ error: "fsgtAlias" });
    expect(await updateFsgtAlias(env.DB, "team:name:none", "opp:o1")).toEqual({ error: "fsgtAlias" });
  });
});
