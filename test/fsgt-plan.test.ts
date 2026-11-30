// The plan step of an FSGT update, with plain data and no database.
import { describe, expect, it } from "vitest";
import { aliasKey, planFsgtUpdate, type FsgtAlias, type FsgtAnswers, type FsgtKnown, type FsgtLine, type FsgtPlanPage, type FsgtRankingRow } from "../app/fsgt";

type Game = Extract<FsgtLine, { kind: "game" }>;

const RACING = { id: "14486", name: "RACING SPORTIF.VE.S" };
const MARDI = { id: "15061", name: "FC MARDI MIXTE" };
const PANAM = { id: "15127", name: "PANAMPRIDE FC MIXTE" };
const CLIMS = { id: "15200", name: "LES CLIMS" };

const game = (values: Partial<Game>): Game => ({
  kind: "game",
  journee: 1,
  date: "2026-10-08",
  home: RACING,
  away: MARDI,
  time: null,
  fieldName: null,
  fieldAddress: null,
  score: null,
  forfeit: null,
  postponed: false,
  ...values,
});

const rankingRow = (rank: number, name: string): FsgtRankingRow => ({ rank, name, pts: 3, played: 1, won: 1, drawn: 0, lost: 0, forfeits: 0, goalsFor: 2, goalsAgainst: 1, diff: 1 });

const teamAlias = (side: { id: string; name: string }, kind: "team" | "opponent", recordId: string): FsgtAlias => ({ alias: aliasKey("team", side.name), name: side.name, fsgtId: side.id, kind, recordId });
const fieldAlias = (name: string, recordId: string): FsgtAlias => ({ alias: aliasKey("field", name), name, fsgtId: null, kind: "field", recordId });

// The app knows the Team Racing, the Opponent Mardi and the Field Choisy, each with its alias.
const known = (values: Partial<FsgtKnown> = {}): FsgtKnown => ({
  seasonId: "s1",
  isPast: false,
  aliases: [teamAlias(RACING, "team", "racing"), teamAlias(MARDI, "opponent", "mardi"), fieldAlias("Choisy n°1 A", "choisy")],
  teams: [{ id: "racing", name: "Racing", seasonId: "s1", format: "seven" }],
  opponents: [{ id: "mardi", name: "FC Mardi" }],
  fields: [{ id: "choisy", name: "Choisy" }],
  fixtures: [],
  ...values,
});

let n = 0;
const plan = (lines: FsgtLine[], k: FsgtKnown = known(), answers?: FsgtAnswers, ranking: FsgtPlanPage["ranking"] = []) => {
  n = 0;
  return planFsgtUpdate({ lines, ranking }, k, answers, () => `new${++n}`);
};

describe("the plan of an FSGT update", () => {
  it("adds a new Fixture of one of our Teams", () => {
    const p = plan([game({ time: "21:00", fieldName: "Choisy n°1 A", fieldAddress: "Paris 12" })]);
    expect(p.outcome).toEqual({ status: "done", games: 1 });
    expect(p.update?.newFixtures).toEqual([
      { id: "new1", teamId: "racing", opponentId: "mardi", fieldId: "choisy", date: "2026-10-08", kickoff: "21:00", isHome: true, journee: 1, ourScore: null, theirScore: null, forfeit: null },
    ]);
    expect(p.update?.changedFixtures).toEqual([]);
    expect([p.teams, p.opponents, p.fields, p.aliases, p.aliasIds]).toEqual([[], [], [], [], []]);
  });

  it("changes the date, the kick-off time, the Field and the score of a known Fixture", () => {
    const k = known({ fixtures: [{ id: "f1", teamId: "racing", opponentId: "mardi", isHome: false }] });
    const before = plan([game({ home: MARDI, away: RACING, journee: 2, date: "2026-10-15", time: "20:30", fieldName: "Choisy n°1 A" })], k);
    expect(before.update?.changedFixtures).toEqual([{ id: "f1", set: { date: "2026-10-15", journee: 2, kickoff: "20:30", fieldId: "choisy" } }]);
    const after = plan([game({ home: MARDI, away: RACING, journee: 2, date: "2026-10-15", score: { home: 3, away: 1 } })], k);
    expect(after.update?.changedFixtures).toEqual([{ id: "f1", set: { date: "2026-10-15", journee: 2, ourScore: 1, theirScore: 3, forfeit: null } }]);
    expect(after.update?.newFixtures).toEqual([]);
    expect(after.outcome).toEqual({ status: "done", games: 1 });
  });

  it("leaves the status and the note of a postponed Fixture as the Admin left them", () => {
    const k = known({ fixtures: [{ id: "f1", teamId: "racing", opponentId: "mardi", isHome: true }] });
    const [change] = plan([game({ postponed: true })], k).update!.changedFixtures;
    expect(change).toEqual({ id: "f1", set: { date: "2026-10-08", journee: 1 } });
  });

  it("records which team forfeited", () => {
    const lines = [
      game({ score: { home: 0, away: 5 }, forfeit: "home" }),
      game({ home: MARDI, away: RACING, score: { home: 0, away: 5 }, forfeit: "home" }),
    ];
    expect(plan(lines).update?.newFixtures.map((f) => [f.isHome, f.ourScore, f.theirScore, f.forfeit])).toEqual([
      [true, 0, 5, "us"],
      [false, 5, 0, "them"],
    ]);
  });

  it("asks about an unknown Team name and changes nothing", () => {
    const p = plan([game({})], known({ aliases: [] }));
    expect(p.outcome).toEqual({
      status: "ask",
      teams: [
        { key: aliasKey("team", RACING.name), name: RACING.name },
        { key: aliasKey("team", MARDI.name), name: MARDI.name },
      ],
      fields: [],
      defaultTeam: "skip",
    });
    expect(p.update).toBeNull();
    expect([p.teams, p.opponents, p.fields, p.aliases, p.aliasIds]).toEqual([[], [], [], [], []]);
  });

  it("asks about an unknown Opponent name and changes nothing", () => {
    const p = plan([game({}), game({ journee: 2, away: PANAM })]);
    expect(p.outcome).toEqual({ status: "ask", teams: [{ key: aliasKey("team", PANAM.name), name: PANAM.name }], fields: [], defaultTeam: "new" });
    expect(p.update).toBeNull();
  });

  it("asks about an unknown Field name and changes nothing", () => {
    const p = plan([game({ fieldName: "Louis Lumière n°2" })]);
    expect(p.outcome).toEqual({ status: "ask", teams: [], fields: [{ key: aliasKey("field", "Louis Lumière n°2"), name: "Louis Lumière n°2" }], defaultTeam: "new" });
    expect(p.update).toBeNull();
  });

  it("keeps the answers as FSGT Aliases, with a new Opponent and a new Field when the Admin says so", () => {
    const answers = { teams: { [aliasKey("team", PANAM.name)]: "new" }, fields: { [aliasKey("field", "Louis Lumière n°2")]: "new" }, ticked: null };
    const p = plan([game({ away: PANAM, fieldName: "Louis Lumière n°2", fieldAddress: "Paris 20" })], known(), answers);
    expect(p.opponents).toEqual([{ id: "new1", name: PANAM.name, archived: false }]);
    expect(p.fields).toEqual([{ id: "new2", name: "Louis Lumière n°2", address: "Paris 20" }]);
    expect(p.aliases).toEqual([teamAlias(PANAM, "opponent", "new1"), fieldAlias("Louis Lumière n°2", "new2")]);
    expect(p.update?.newFixtures).toMatchObject([{ opponentId: "new1", fieldId: "new2" }]);
  });

  it("uses the Opponent and the Field that have the same name for the answer \"new\", accented capitals too", () => {
    const ETOILE = { id: "15300", name: "ÉTOILE FC" };
    const answers = { teams: { [aliasKey("team", ETOILE.name)]: "new" }, fields: { [aliasKey("field", "École n°1")]: "new" }, ticked: null };
    const k = known({ opponents: [{ id: "mardi", name: "FC Mardi" }, { id: "etoile", name: "Étoile FC" }], fields: [{ id: "choisy", name: "Choisy" }, { id: "ecole", name: "École n°1" }] });
    const p = plan([game({ away: ETOILE, fieldName: "École n°1" })], k, answers);
    expect([p.opponents, p.fields]).toEqual([[], []]);
    expect(p.aliases).toEqual([teamAlias(ETOILE, "opponent", "etoile"), fieldAlias("École n°1", "ecole")]);
    expect(p.update?.newFixtures).toMatchObject([{ opponentId: "etoile", fieldId: "ecole" }]);
  });

  it("asks nothing about a known alias, by id or by name", () => {
    const renamed = plan([game({ away: { id: MARDI.id, name: "FC MARDI" } })]);
    expect(renamed.outcome).toEqual({ status: "done", games: 1 });
    expect(renamed.aliases).toEqual([{ alias: aliasKey("team", "FC MARDI"), name: "FC MARDI", fsgtId: MARDI.id, kind: "opponent", recordId: "mardi" }]);
    const noId = plan([game({ home: { id: null, name: RACING.name }, away: { id: null, name: MARDI.name } })]);
    expect(noId.outcome).toEqual({ status: "done", games: 1 });
    expect(noId.aliases).toEqual([]);
  });

  it("gives the Other Games, with the Opponent where the name matches one", () => {
    const p = plan([game({}), game({ home: MARDI, away: CLIMS, time: "20:00", score: { home: 2, away: 2 } })]);
    expect(p.outcome).toEqual({ status: "done", games: 1 });
    expect(p.update?.otherGames).toEqual([
      { journee: 1, date: "2026-10-08", time: "20:00", home: { name: MARDI.name, opponentId: "mardi" }, away: { name: CLIMS.name, opponentId: null }, score: { home: 2, away: 2 }, forfeit: null },
    ]);
  });

  it("copies the FSGT Ranking and links each row to its Team or Opponent", () => {
    const rows = [rankingRow(1, MARDI.name), rankingRow(2, RACING.name), rankingRow(3, CLIMS.name)];
    expect(plan([game({})], known(), undefined, rows).update?.ranking).toEqual([
      { ...rows[0], ref: { kind: "opponent", id: "mardi" } },
      { ...rows[1], ref: { kind: "team", id: "racing" } },
      { ...rows[2], ref: null },
    ]);
  });
});
