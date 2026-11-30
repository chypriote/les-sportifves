import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { aliasKey, fsgtUrl, parseFsgtPage, type FsgtLine, type FsgtSide, type OtherGame, type RankingEntry } from "./fsgt";
import { fields, fixtures, fsgtAliases, fsgtRests, fsgtTournaments, opponents, seasons, teamPlayers, teams, type FsgtAliasKind } from "./db/schema";

export type FsgtError = "fsgtTournament" | "fsgtGroup" | "fsgtLabel" | "fsgtSeason" | "fsgtFetch" | "fsgtUnreadable" | "fsgtAlias";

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
  const [season] = await drizzle(d1).select({ id: seasons.id }).from(seasons).where(eq(seasons.id, input.seasonId));
  return season ? null : "fsgtSeason";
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

type Hit = { kind: FsgtAliasKind; recordId: string };

// Finds what an FSGT name stands for. The id of a live page comes first, then the name.
async function makeResolver(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const aliasRows = await db.select().from(fsgtAliases);
  const byKey = new Map(aliasRows.map((r) => [r.alias, r]));
  const byId = new Map(aliasRows.filter((r) => r.fsgtId && r.alias.startsWith("team:")).map((r) => [r.fsgtId!, r]));
  const allTeams = await db.select({ id: teams.id, name: teams.name, seasonId: teams.seasonId, format: teams.format }).from(teams);
  const teamById = new Map(allTeams.map((x) => [x.id, x]));
  const fieldIds = new Set((await db.select({ id: fields.id }).from(fields)).map((f) => f.id));
  const lower = (s: string) => s.toLowerCase();
  const sameNameInSeason = (name: string) => allTeams.find((x) => x.seasonId === seasonId && x.format === "seven" && lower(x.name) === lower(name));

  // A Team of another Season stands for the Team of this Season that has the same name.
  const inSeason = (hit: Hit): Hit | null => {
    if (hit.kind !== "team") return hit;
    const team = teamById.get(hit.recordId);
    if (!team) return null;
    if (team.seasonId === seasonId) return hit;
    const same = sameNameInSeason(team.name);
    return same ? { kind: "team", recordId: same.id } : null;
  };

  const remember = async (scope: "team" | "field", name: string, fsgtId: string | null, kind: FsgtAliasKind, recordId: string) => {
    const alias = aliasKey(scope, name);
    const known = byKey.get(alias);
    if (known) {
      if (fsgtId && !known.fsgtId) {
        await db.update(fsgtAliases).set({ fsgtId }).where(eq(fsgtAliases.alias, alias));
        known.fsgtId = fsgtId;
        if (scope === "team") byId.set(fsgtId, known);
      }
      return;
    }
    const row = { alias, name, fsgtId, kind, recordId };
    await db.insert(fsgtAliases).values(row).onConflictDoNothing();
    byKey.set(alias, row);
    if (fsgtId && scope === "team") byId.set(fsgtId, row);
  };

  const rowOf = (side: FsgtSide) => (side.id ? byId.get(side.id) : undefined) ?? byKey.get(aliasKey("team", side.name));

  return {
    teams: allTeams,
    addTeam(team: { id: string; name: string; seasonId: string; format: "five" | "seven" }) {
      allTeams.push(team);
      teamById.set(team.id, team);
    },
    team(side: FsgtSide): Hit | null {
      const row = rowOf(side);
      return row ? inSeason({ kind: row.kind, recordId: row.recordId }) : null;
    },
    field(name: string): string | null {
      const row = byKey.get(aliasKey("field", name));
      return row && fieldIds.has(row.recordId) ? row.recordId : null;
    },
    // A known id with a new name, or a known name with a new id, joins the same record without a question.
    async join(side: FsgtSide) {
      const row = rowOf(side);
      if (row) await remember("team", side.name, side.id, row.kind, row.recordId);
    },
    rememberTeam: (side: FsgtSide, hit: Hit) => remember("team", side.name, side.id, hit.kind, hit.recordId),
    rememberField: (name: string, fieldId: string) => {
      fieldIds.add(fieldId);
      return remember("field", name, null, "field", fieldId);
    },
  };
}

export type FsgtAnswers = {
  // Keyed by the name key of the FSGT name: "team:<id>", "opp:<id>", "new" or "skip" for a team; a Field id or "new" for a Field.
  teams: Record<string, string>;
  fields: Record<string, string>;
  // The names the Admin ticked as the association's Teams (past Tournaments only); null before that question.
  ticked: string[] | null;
};

export const noAnswers: FsgtAnswers = { teams: {}, fields: {}, ticked: null };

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

function sidesOf(lines: FsgtLine[]): FsgtSide[] {
  const out = new Map<string, FsgtSide>();
  for (const l of lines) for (const s of l.kind === "rest" ? [l.team] : [l.home, l.away]) out.set(aliasKey("team", s.name), s);
  return [...out.values()];
}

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
  const r = await makeResolver(d1, t.seasonId);
  const lines = page.lines;
  const sides = sidesOf(lines);
  for (const s of sides) await r.join(s);
  const nameKey = (s: FsgtSide) => aliasKey("team", s.name);
  const unresolved = () => sides.filter((s) => !r.team(s));

  if (t.isPast) {
    const unknown = unresolved();
    if (unknown.length && !answers.ticked) return { status: "ticks", names: unknown.map((s) => ({ key: nameKey(s), name: s.name })) };
    for (const s of unknown) {
      const ours = answers.ticked!.includes(nameKey(s));
      const same = (rows: { id: string; name: string }[]) => rows.find((x) => x.name.toLowerCase() === s.name.toLowerCase())?.id;
      if (ours) {
        let id = same(r.teams.filter((x) => x.seasonId === t.seasonId && x.format === "seven"));
        if (!id) {
          id = crypto.randomUUID();
          await db.insert(teams).values({ id, seasonId: t.seasonId, name: s.name, format: "seven", archived: true });
          r.addTeam({ id, name: s.name, seasonId: t.seasonId, format: "seven" });
        }
        await r.rememberTeam(s, { kind: "team", recordId: id });
      } else {
        let id = same(await db.select({ id: opponents.id, name: opponents.name }).from(opponents));
        if (!id) {
          id = crypto.randomUUID();
          await db.insert(opponents).values({ id, name: s.name, archived: true });
        }
        await r.rememberTeam(s, { kind: "opponent", recordId: id });
      }
    }
  } else {
    await applyTeamAnswers(d1, r, sides, answers.teams);
    const ask = await questions(d1, r, t.seasonId, lines, sides);
    const addressOf = new Map(lines.flatMap((l) => (l.kind === "game" && l.fieldName ? [[aliasKey("field", l.fieldName), l.fieldAddress ?? l.fieldName] as const] : [])));
    await applyFieldAnswers(d1, r, ask.fields, answers.fields, addressOf);
    const open = ask.fields.filter((f) => !r.field(f.name));
    if (ask.teams.length || open.length) {
      const [ourTeams, opponentRows, fieldList] = await Promise.all([
        db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.seasonId, t.seasonId), eq(teams.format, "seven"), eq(teams.archived, false))).orderBy(asc(teams.name)),
        db.select({ id: opponents.id, name: opponents.name }).from(opponents).where(eq(opponents.archived, false)).orderBy(asc(opponents.name)),
        db.select({ id: fields.id, name: fields.name }).from(fields).orderBy(asc(fields.name)),
      ]);
      return {
        status: "ask",
        teams: ask.teams.map((s) => ({ key: nameKey(s), name: s.name })),
        fields: open.map((f) => ({ key: aliasKey("field", f.name), name: f.name })),
        defaultTeam: ask.hasTeam ? "new" : "skip",
        ourTeams,
        opponents: opponentRows,
        fieldList,
      };
    }
  }

  let games = 0;
  const rests: { tournamentId: string; journee: number; teamId: string; date: string }[] = [];
  for (const line of lines) {
    if (line.kind === "rest") {
      const hit = r.team(line.team);
      if (hit?.kind === "team") rests.push({ tournamentId, journee: line.journee, teamId: hit.recordId, date: line.date });
      continue;
    }
    const home = r.team(line.home);
    const away = r.team(line.away);
    const homeOurs = home?.kind === "team";
    if (homeOurs === (away?.kind === "team")) continue;
    const ours = homeOurs ? home : away;
    const other = homeOurs ? away : home;
    if (!ours || other?.kind !== "opponent") continue;
    const fieldId = line.fieldName ? r.field(line.fieldName) : null;
    const ourScore = line.score ? (homeOurs ? line.score.home : line.score.away) : null;
    const theirScore = line.score ? (homeOurs ? line.score.away : line.score.home) : null;
    const forfeit = line.forfeit ? ((line.forfeit === "home") === homeOurs ? "us" : "them") : null;
    const [existing] = await db
      .select({ id: fixtures.id })
      .from(fixtures)
      .where(and(eq(fixtures.tournamentId, tournamentId), eq(fixtures.teamId, ours.recordId), eq(fixtures.opponentId, other.recordId), eq(fixtures.isHome, homeOurs)));
    if (existing) {
      // A typed score is overwritten, a score is never cleared, and the status and the note stay as the Admin left them.
      await db
        .update(fixtures)
        .set({
          date: line.date,
          journee: line.journee,
          ...(line.time ? { kickoff: line.time } : {}),
          ...(fieldId ? { fieldId } : {}),
          ...(line.score ? { ourScore, theirScore, forfeit } : {}),
        })
        .where(eq(fixtures.id, existing.id));
    } else {
      await db.insert(fixtures).values({
        id: crypto.randomUUID(),
        seasonId: t.seasonId,
        teamId: ours.recordId,
        opponentId: other.recordId,
        fieldId,
        date: line.date,
        kickoff: line.time,
        isHome: homeOurs,
        journee: line.journee,
        tournamentId,
        ourScore,
        theirScore,
        forfeit,
      });
    }
    games++;
  }
  await db.delete(fsgtRests).where(eq(fsgtRests.tournamentId, tournamentId));
  if (rests.length) await db.insert(fsgtRests).values(rests).onConflictDoNothing();
  // Other Games and the ranking are replaced with the rest. A name that matches no Opponent stays plain text.
  const opponentOf = (side: FsgtSide) => {
    const hit = r.team(side);
    return hit?.kind === "opponent" ? hit.recordId : null;
  };
  const otherGames: OtherGame[] = [];
  for (const line of lines) {
    if (line.kind !== "game" || r.team(line.home)?.kind === "team" || r.team(line.away)?.kind === "team") continue;
    otherGames.push({
      journee: line.journee,
      date: line.date,
      time: line.time,
      home: { name: line.home.name, opponentId: opponentOf(line.home) },
      away: { name: line.away.name, opponentId: opponentOf(line.away) },
      score: line.score,
      forfeit: line.forfeit,
    });
  }
  const ranking: RankingEntry[] = page.ranking.map((row) => {
    const hit = r.team({ id: null, name: row.name });
    return { ...row, ref: hit ? { kind: hit.kind === "team" ? "team" : "opponent", id: hit.recordId } : null };
  });
  await db.update(fsgtTournaments).set({ updatedAt: new Date().toISOString(), otherGames, ranking }).where(eq(fsgtTournaments.id, tournamentId));
  return { status: "done", games };
}

type Resolver = Awaited<ReturnType<typeof makeResolver>>;

async function applyTeamAnswers(d1: D1Database, r: Resolver, sides: FsgtSide[], answers: Record<string, string>) {
  const db = drizzle(d1);
  for (const s of sides) {
    if (r.team(s)) continue;
    const answer = answers[aliasKey("team", s.name)];
    if (!answer || answer === "skip") continue;
    if (answer.startsWith("team:")) {
      const id = answer.slice(5);
      if (r.teams.some((x) => x.id === id && x.format === "seven")) await r.rememberTeam(s, { kind: "team", recordId: id });
    } else if (answer.startsWith("opp:")) {
      const id = answer.slice(4);
      const [row] = await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.id, id));
      if (row) await r.rememberTeam(s, { kind: "opponent", recordId: id });
    } else if (answer === "new") {
      const [same] = await db.select({ id: opponents.id }).from(opponents).where(sql`lower(${opponents.name}) = ${s.name.toLowerCase()}`);
      const id = same?.id ?? crypto.randomUUID();
      if (!same) await db.insert(opponents).values({ id, name: s.name });
      await r.rememberTeam(s, { kind: "opponent", recordId: id });
    }
  }
}

// The names still unclear on a live page. When no side is one of our Teams yet, every name is asked once;
// then only the clubs and Fields of the lines that have one of our Teams.
async function questions(d1: D1Database, r: Resolver, _seasonId: string, lines: FsgtLine[], sides: FsgtSide[]) {
  void d1;
  const hasTeam = sides.some((s) => r.team(s)?.kind === "team");
  const teamsAsked = new Map<string, FsgtSide>();
  const fieldsAsked = new Map<string, { name: string }>();
  for (const l of lines) {
    if (l.kind === "rest") {
      if (!hasTeam && !r.team(l.team)) teamsAsked.set(aliasKey("team", l.team.name), l.team);
      continue;
    }
    const home = r.team(l.home);
    const away = r.team(l.away);
    const ours = home?.kind === "team" || away?.kind === "team";
    if (hasTeam && !ours) continue;
    if (!home) teamsAsked.set(aliasKey("team", l.home.name), l.home);
    if (!away) teamsAsked.set(aliasKey("team", l.away.name), l.away);
    if (ours && l.fieldName && !r.field(l.fieldName)) fieldsAsked.set(aliasKey("field", l.fieldName), { name: l.fieldName });
  }
  return { hasTeam, teams: [...teamsAsked.values()], fields: [...fieldsAsked.values()] };
}

async function applyFieldAnswers(d1: D1Database, r: Resolver, asked: { name: string }[], answers: Record<string, string>, addressOf: Map<string, string>) {
  const db = drizzle(d1);
  for (const f of asked) {
    const key = aliasKey("field", f.name);
    const answer = answers[key];
    if (!answer || r.field(f.name)) continue;
    if (answer === "new") {
      const [same] = await db.select({ id: fields.id }).from(fields).where(sql`lower(${fields.name}) = ${f.name.toLowerCase()}`);
      const id = same?.id ?? crypto.randomUUID();
      if (!same) await db.insert(fields).values({ id, name: f.name, address: addressOf.get(key) ?? f.name, isUsed: false });
      await r.rememberField(f.name, id);
    } else {
      const [row] = await db.select({ id: fields.id }).from(fields).where(eq(fields.id, answer));
      if (row) await r.rememberField(f.name, row.id);
    }
  }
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
