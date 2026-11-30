import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { fsgtUrl, noAnswers, parseFsgtPage, planFsgtUpdate, type FsgtAnswers, type FsgtPlanPage, type OtherGame } from "./fsgt";
import { fields, fixtures, fsgtAliases, fsgtRests, fsgtTournaments, opponents, seasons, teamPlayers, teams, type FsgtAliasKind } from "./db/schema";
import { seasonExists } from "./seasons.server";

export type FsgtError = "fsgtTournament" | "fsgtGroup" | "fsgtLabel" | "fsgtSeason" | "fsgtFetch" | "fsgtUnreadable" | "fsgtAlias";

export { noAnswers, type FsgtAnswers };

// Gives the decoded HTML of an FSGT page, or throws.
export type FsgtFetch = (url: string) => Promise<string>;

export const fetchFsgt: FsgtFetch = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FSGT answered ${res.status}`);
  return new TextDecoder("iso-8859-1").decode(await res.arrayBuffer());
};

export type FsgtTournamentInput = { fsgtGroup: string; label: string; seasonId: string; isPast: boolean; isPublished: boolean };

async function checkInput(d1: D1Database, input: FsgtTournamentInput): Promise<FsgtError | null> {
  if (!/^\d{1,8}$/.test(input.fsgtGroup.trim())) return "fsgtGroup";
  if (!input.label.trim()) return "fsgtLabel";
  return (await seasonExists(d1, input.seasonId)) ? null : "fsgtSeason";
}

const tournamentValues = (input: FsgtTournamentInput) => ({
  fsgtGroup: input.fsgtGroup.trim(),
  label: input.label.trim(),
  seasonId: input.seasonId,
  isPast: input.isPast,
  isPublished: input.isPublished,
});

export async function createFsgtTournament(d1: D1Database, input: FsgtTournamentInput): Promise<{ id: string } | { error: FsgtError }> {
  const error = await checkInput(d1, input);
  if (error) return { error };
  const id = crypto.randomUUID();
  await drizzle(d1).insert(fsgtTournaments).values({ id, ...tournamentValues(input), updatedAt: new Date().toISOString() });
  return { id };
}

export async function updateFsgtTournament(d1: D1Database, id: string, input: FsgtTournamentInput): Promise<{ error?: FsgtError }> {
  const error = await checkInput(d1, input);
  if (error) return { error };
  const [row] = await drizzle(d1)
    .update(fsgtTournaments)
    .set({ ...tournamentValues(input), updatedAt: new Date().toISOString() })
    .where(eq(fsgtTournaments.id, id))
    .returning({ id: fsgtTournaments.id });
  return row ? {} : { error: "fsgtTournament" };
}

export async function setFsgtPublished(d1: D1Database, id: string, isPublished: boolean): Promise<{ error?: FsgtError }> {
  const [row] = await drizzle(d1).update(fsgtTournaments).set({ isPublished }).where(eq(fsgtTournaments.id, id)).returning({ id: fsgtTournaments.id });
  return row ? {} : { error: "fsgtTournament" };
}

export type FsgtOutcome =
  | { status: "done"; games: number }
  | { status: "ticks"; names: { key: string; name: string }[] }
  | {
      status: "ask";
      teams: { key: string; name: string }[];
      fields: { key: string; name: string }[];
      defaultTeam: "new" | "skip";
      ourTeams: { id: string; name: string }[];
      opponents: { id: string; name: string }[];
      fieldList: { id: string; name: string }[];
    }
  | { error: FsgtError };

type Tournament = typeof fsgtTournaments.$inferSelect;

// Reads the FSGT page of a Tournament and creates or updates the Fixtures of our Teams. Nothing is written
// before the page is read, and an unclear name stops the update with a question.
export async function updateFromFsgt(d1: D1Database, tournamentId: string, fetchPage: FsgtFetch, answers: FsgtAnswers = noAnswers): Promise<FsgtOutcome> {
  const db = drizzle(d1);
  const [t] = await db.select().from(fsgtTournaments).where(eq(fsgtTournaments.id, tournamentId));
  if (!t) return { error: "fsgtTournament" };
  let html: string;
  try {
    html = await fetchPage(fsgtUrl(t.fsgtGroup, t.isPast));
  } catch {
    return { error: "fsgtFetch" };
  }
  const page = parseFsgtPage(html);
  if (!page?.ranking) return { error: "fsgtUnreadable" };
  const outcome = await applyFsgtUpdate(d1, t, { lines: page.lines, ranking: page.ranking }, answers);
  if (outcome.status !== "ask") return outcome;
  // The records the Admin may choose for an unclear name.
  const [ourTeams, opponentRows, fieldList] = await Promise.all([
    db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.seasonId, t.seasonId), eq(teams.format, "seven"), eq(teams.archived, false))).orderBy(asc(teams.name)),
    db.select({ id: opponents.id, name: opponents.name }).from(opponents).where(eq(opponents.archived, false)).orderBy(asc(opponents.name)),
    db.select({ id: fields.id, name: fields.name }).from(fields).orderBy(asc(fields.name)),
  ]);
  return { ...outcome, ourTeams, opponents: opponentRows, fieldList };
}

// The apply step: reads what the app knows, asks the plan step, and writes the changes. No other code of the update writes.
async function applyFsgtUpdate(d1: D1Database, t: Tournament, page: FsgtPlanPage, answers: FsgtAnswers) {
  const db = drizzle(d1);
  const plan = planFsgtUpdate(
    page,
    {
      seasonId: t.seasonId,
      isPast: t.isPast,
      aliases: await db.select().from(fsgtAliases),
      teams: await db.select({ id: teams.id, name: teams.name, seasonId: teams.seasonId, format: teams.format }).from(teams),
      opponents: await db.select({ id: opponents.id, name: opponents.name }).from(opponents),
      fields: await db.select({ id: fields.id, name: fields.name }).from(fields),
      fixtures: await db
        .select({ id: fixtures.id, teamId: fixtures.teamId, opponentId: fixtures.opponentId, isHome: fixtures.isHome })
        .from(fixtures)
        .where(eq(fixtures.tournamentId, t.id)),
    },
    answers,
  );
  for (const team of plan.teams) await db.insert(teams).values({ ...team, seasonId: t.seasonId, format: "seven", archived: true });
  for (const opponent of plan.opponents) await db.insert(opponents).values(opponent);
  for (const field of plan.fields) await db.insert(fields).values({ ...field, isUsed: false });
  for (const alias of plan.aliases) await db.insert(fsgtAliases).values(alias).onConflictDoNothing();
  for (const { alias, fsgtId } of plan.aliasIds) await db.update(fsgtAliases).set({ fsgtId }).where(eq(fsgtAliases.alias, alias));
  if (!plan.update) return plan.outcome;
  const { newFixtures, changedFixtures, rests, otherGames, ranking } = plan.update;
  for (const fixture of newFixtures) await db.insert(fixtures).values({ ...fixture, seasonId: t.seasonId, tournamentId: t.id });
  for (const { id, set } of changedFixtures) await db.update(fixtures).set(set).where(eq(fixtures.id, id));
  await db.delete(fsgtRests).where(eq(fsgtRests.tournamentId, t.id));
  if (rests.length) await db.insert(fsgtRests).values(rests.map((rest) => ({ ...rest, tournamentId: t.id }))).onConflictDoNothing();
  await db.update(fsgtTournaments).set({ updatedAt: new Date().toISOString(), otherGames, ranking }).where(eq(fsgtTournaments.id, t.id));
  return plan.outcome;
}

export type AliasRow = { alias: string; name: string; kind: FsgtAliasKind; recordId: string; recordName: string | null };

export async function listFsgtAliases(d1: D1Database): Promise<AliasRow[]> {
  const db = drizzle(d1);
  const rows = await db.select().from(fsgtAliases).orderBy(asc(fsgtAliases.name));
  const names = new Map<string, string>();
  for (const x of await db.select({ id: teams.id, name: teams.name }).from(teams)) names.set(`team:${x.id}`, x.name);
  for (const x of await db.select({ id: opponents.id, name: opponents.name }).from(opponents)) names.set(`opponent:${x.id}`, x.name);
  for (const x of await db.select({ id: fields.id, name: fields.name }).from(fields)) names.set(`field:${x.id}`, x.name);
  return rows.map((a) => ({ alias: a.alias, name: a.name, kind: a.kind, recordId: a.recordId, recordName: names.get(`${a.kind}:${a.recordId}`) ?? null }));
}

// target is "team:<id>", "opp:<id>" or "field:<id>"; a team name goes to a Team or an Opponent, a Field name to a Field.
export async function updateFsgtAlias(d1: D1Database, alias: string, target: string): Promise<{ error?: FsgtError }> {
  const db = drizzle(d1);
  const [row] = await db.select().from(fsgtAliases).where(eq(fsgtAliases.alias, alias));
  if (!row) return { error: "fsgtAlias" };
  const id = target.slice(target.indexOf(":") + 1);
  let kind: FsgtAliasKind;
  if (alias.startsWith("field:") && target.startsWith("field:")) {
    kind = "field";
    if (!(await db.select({ id: fields.id }).from(fields).where(eq(fields.id, id))).length) return { error: "fsgtAlias" };
  } else if (alias.startsWith("team:") && target.startsWith("team:")) {
    kind = "team";
    if (!(await db.select({ id: teams.id }).from(teams).where(and(eq(teams.id, id), eq(teams.format, "seven")))).length) return { error: "fsgtAlias" };
  } else if (alias.startsWith("team:") && target.startsWith("opp:")) {
    kind = "opponent";
    if (!(await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.id, id))).length) return { error: "fsgtAlias" };
  } else return { error: "fsgtAlias" };
  await db.update(fsgtAliases).set({ kind, recordId: id }).where(eq(fsgtAliases.alias, alias));
  return {};
}

export type CalendarGame = {
  id: string;
  date: string;
  kickoff: string | null;
  fieldId: string | null;
  fieldName: string | null;
  isHome: boolean;
  teamId: string;
  teamName: string;
  opponentId: string;
  opponentName: string;
  ourScore: number | null;
  theirScore: number | null;
  forfeit: "us" | "them" | null;
  status: "scheduled" | "postponed" | "cancelled";
  note: string | null;
};

export type CalendarJournee = {
  journee: number;
  date: string;
  games: CalendarGame[];
  otherGames: OtherGame[];
  rests: { teamId: string; teamName: string }[];
};

// The most common date of a Journée; the earliest one when there is a tie.
export function usualDate(dates: string[]): string {
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(d, (counts.get(d) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

// What /calendrier-foot-7 shows. Adherents see published Tournaments only. With no `tournamentId` the page opens on the
// latest published Tournament that has a game of the viewer's Team, else on the latest.
export async function getFsgtCalendar(d1: D1Database, opts: { personId: string; isAdmin: boolean; tournamentId: string | null; teamId: string | null }) {
  const db = drizzle(d1);
  const all = await db
    .select({
      id: fsgtTournaments.id,
      label: fsgtTournaments.label,
      fsgtGroup: fsgtTournaments.fsgtGroup,
      seasonId: fsgtTournaments.seasonId,
      seasonName: seasons.name,
      seasonStart: seasons.startDate,
      isPast: fsgtTournaments.isPast,
      isPublished: fsgtTournaments.isPublished,
      updatedAt: fsgtTournaments.updatedAt,
    })
    .from(fsgtTournaments)
    .innerJoin(seasons, eq(seasons.id, fsgtTournaments.seasonId));
  const visible = all.filter((x) => opts.isAdmin || x.isPublished);
  const ownRows = await db
    .select({ id: teams.id })
    .from(teams)
    .leftJoin(teamPlayers, eq(teamPlayers.teamId, teams.id))
    .where(sql`${teams.captainId} = ${opts.personId} or ${teamPlayers.personId} = ${opts.personId}`);
  const ownTeamIds = [...new Set(ownRows.map((x) => x.id))];
  const dated = await db.select({ tournamentId: fixtures.tournamentId, teamId: fixtures.teamId, date: fixtures.date }).from(fixtures).where(isNotNull(fixtures.tournamentId));
  const lastDate = (id: string, seasonStart: string) => dated.filter((d) => d.tournamentId === id).reduce((m, d) => (d.date > m ? d.date : m), seasonStart);
  const latest = (list: typeof visible) => [...list].sort((a, b) => lastDate(b.id, b.seasonStart).localeCompare(lastDate(a.id, a.seasonStart)))[0];
  const withOwn = visible.filter((x) => x.isPublished && dated.some((d) => d.tournamentId === x.id && ownTeamIds.includes(d.teamId)));
  const selected = visible.find((x) => x.id === opts.tournamentId) ?? latest(withOwn) ?? latest(visible) ?? null;
  const ourTeams = selected
    ? await db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.seasonId, selected.seasonId), eq(teams.format, "seven"), eq(teams.archived, false))).orderBy(asc(teams.name))
    : [];
  const journees: CalendarJournee[] = [];
  const [stored] = selected ? await db.select({ otherGames: fsgtTournaments.otherGames, ranking: fsgtTournaments.ranking }).from(fsgtTournaments).where(eq(fsgtTournaments.id, selected.id)) : [];
  const ranking = stored?.ranking ?? [];
  const otherGames = opts.teamId ? [] : (stored?.otherGames ?? []);
  // Jersey colours of the Teams and Opponents of this page, by id. A record with no colour is left out.
  const kits: Record<string, string[]> = {};
  if (selected) {
    const kitRows = [
      ...(await db.select({ id: teams.id, kit: teams.kitHome }).from(teams).where(eq(teams.seasonId, selected.seasonId))),
      ...(await db.select({ id: opponents.id, kit: opponents.kitHome }).from(opponents)),
    ];
    for (const k of kitRows) if (k.kit?.length) kits[k.id] = k.kit;
  }
  if (selected) {
    const rows = await db
      .select({
        id: fixtures.id,
        date: fixtures.date,
        kickoff: fixtures.kickoff,
        journee: fixtures.journee,
        fieldId: fixtures.fieldId,
        fieldName: fields.name,
        isHome: fixtures.isHome,
        teamId: fixtures.teamId,
        teamName: teams.name,
        opponentId: fixtures.opponentId,
        opponentName: opponents.name,
        ourScore: fixtures.ourScore,
        theirScore: fixtures.theirScore,
        forfeit: fixtures.forfeit,
        status: fixtures.status,
        note: fixtures.note,
      })
      .from(fixtures)
      .innerJoin(teams, eq(teams.id, fixtures.teamId))
      .innerJoin(opponents, eq(opponents.id, fixtures.opponentId))
      .leftJoin(fields, eq(fields.id, fixtures.fieldId))
      .where(and(eq(fixtures.tournamentId, selected.id), isNotNull(fixtures.journee)))
      .orderBy(asc(fixtures.date), asc(fixtures.kickoff), asc(teams.name));
    const restRows = await db
      .select({ journee: fsgtRests.journee, date: fsgtRests.date, teamId: fsgtRests.teamId, teamName: teams.name })
      .from(fsgtRests)
      .innerJoin(teams, eq(teams.id, fsgtRests.teamId))
      .where(eq(fsgtRests.tournamentId, selected.id))
      .orderBy(asc(teams.name));
    const numbers = [...new Set([...rows.map((x) => x.journee!), ...restRows.map((x) => x.journee), ...otherGames.map((x) => x.journee)])].sort((a, b) => a - b);
    for (const n of numbers) {
      const games = rows.filter((x) => x.journee === n).map((g) => ({ ...g, journee: undefined }));
      const rests = restRows.filter((x) => x.journee === n);
      const others = otherGames.filter((x) => x.journee === n);
      const date = usualDate([...games.map((g) => g.date), ...rests.map((x) => x.date), ...others.map((x) => x.date)]);
      const shown = opts.teamId ? { games: games.filter((g) => g.teamId === opts.teamId), rests: rests.filter((x) => x.teamId === opts.teamId) } : { games, rests };
      if (shown.games.length || shown.rests.length || others.length) {
        journees.push({ journee: n, date, games: shown.games, otherGames: others, rests: shown.rests.map((x) => ({ teamId: x.teamId, teamName: x.teamName })) });
      }
    }
  }
  return {
    tournaments: visible
      .sort((a, b) => lastDate(b.id, b.seasonStart).localeCompare(lastDate(a.id, a.seasonStart)))
      .map((x) => ({ ...x, seasonStart: undefined })),
    selected: selected ? { ...selected, seasonStart: undefined } : null,
    ourTeams,
    ownTeamIds,
    journees,
    ranking,
    kits,
  };
}

export async function listSeasonOptions(d1: D1Database) {
  return drizzle(d1).select({ id: seasons.id, name: seasons.name }).from(seasons).orderBy(asc(seasons.startDate));
}

export async function recordOptions(d1: D1Database, seasonId: string | null) {
  const db = drizzle(d1);
  const [ourTeams, opponentRows, fieldRows] = await Promise.all([
    seasonId
      ? db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.seasonId, seasonId), eq(teams.format, "seven"), eq(teams.archived, false))).orderBy(asc(teams.name))
      : Promise.resolve([]),
    db.select({ id: opponents.id, name: opponents.name }).from(opponents).orderBy(asc(opponents.name)),
    db.select({ id: fields.id, name: fields.name }).from(fields).orderBy(asc(fields.name)),
  ]);
  return { ourTeams, opponents: opponentRows, fields: fieldRows };
}

export async function fsgtTournament(d1: D1Database, id: string) {
  const [row] = await drizzle(d1).select().from(fsgtTournaments).where(eq(fsgtTournaments.id, id));
  return row ?? null;
}

// For tests and the page: the Fixtures of a Tournament by id.
export async function fixturesOfTournament(d1: D1Database, tournamentId: string) {
  return drizzle(d1).select().from(fixtures).where(inArray(fixtures.tournamentId, [tournamentId]));
}
