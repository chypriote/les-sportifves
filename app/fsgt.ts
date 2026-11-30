// Reads the pages of the FSGT website (footfsgtidf.org) and plans an update from a page. Pure: no database, no fetch.
import type { FsgtAliasKind } from "./db/schema";

export type FsgtSide = { id: string | null; name: string };

export type FsgtLine =
  | { kind: "rest"; journee: number; date: string; team: FsgtSide }
  | {
      kind: "game";
      journee: number;
      date: string;
      home: FsgtSide;
      away: FsgtSide;
      // Only the live page gives a time and a Field, and only for a game not played yet.
      time: string | null;
      fieldName: string | null;
      fieldAddress: string | null;
      score: { home: number; away: number } | null;
      forfeit: "home" | "away" | null;
      postponed: boolean;
    };

// One row of the FSGT ranking, as the page gives it. The app counts nothing.
export type FsgtRankingRow = {
  rank: number;
  name: string;
  pts: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  forfeits: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
};

export type FsgtPage = { title: string; lines: FsgtLine[]; ranking: FsgtRankingRow[] | null };

// What the page stores for a ranking row: the row, plus the Team or Opponent its name stands for.
export type RankingEntry = FsgtRankingRow & { ref: { kind: "team" | "opponent"; id: string } | null };

// A game between two other clubs. opponentId is set when the name matches an Opponent.
export type OtherGame = {
  journee: number;
  date: string;
  time: string | null;
  home: { name: string; opponentId: string | null };
  away: { name: string; opponentId: string | null };
  score: { home: number; away: number } | null;
  forfeit: "home" | "away" | null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
      if (dec) return String.fromCodePoint(Number(dec));
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      return ENTITIES[String(name).toLowerCase()] ?? all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

// "08/10/2026" (live page) or "09-10-2025" (archive page) to "2026-10-08".
function isoDate(cell: string): string | null {
  const m = /(\d{2})[/-](\d{2})[/-](\d{4})/.exec(cell);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

function side(cell: string): FsgtSide {
  const id = /annuaire\.php\?e=(\d+)/.exec(cell)?.[1] ?? null;
  return { id, name: text(cell) };
}

const isRest = (s: FsgtSide) => s.name.toUpperCase() === "EXEMPT" || s.id === "999";

// "Choisy n°1 A - 21h00", "La Courneuve - n°2B - 20h - 93 La Courneuve", "Porte d Auteuil A – 21h30".
function parseField(value: string): { name: string; time: string; address: string | null } | null {
  const m = /^(.*?)\s*[-–]\s*(\d{1,2})h(\d{2})?\s*(?:[-–]\s*(.*))?$/.exec(value);
  if (!m || !m[1]) return null;
  return { name: m[1].trim(), time: `${m[2].padStart(2, "0")}:${m[3] ?? "00"}`, address: m[4]?.trim() || null };
}

// "5 - 7", "0F - 5" (the left side forfeited), "5 - 0F". A "P" mark counts as a plain score.
function parseScore(value: string): { home: number; away: number; forfeit: "home" | "away" | null } | null {
  const m = /^(\d+)([FP]?)\s*-\s*(\d+)([FP]?)$/.exec(value);
  if (!m) return null;
  return { home: Number(m[1]), away: Number(m[3]), forfeit: m[2] === "F" ? "home" : m[4] === "F" ? "away" : null };
}

// The ranking table: the one with an "Equipe" header. Columns are found by their header, so the live page
// (F) and the archive page (F/P) both read. Null when the table is missing or any row is unreadable.
function parseRanking(html: string): FsgtRankingRow[] | null {
  for (const table of html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)) {
    const rows = table[0].split(/<tr[^>]*>/i).slice(1).map((r) => [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => text(c[1])));
    const head = rows[0]?.map((h) => h.toUpperCase());
    if (!head?.includes("EQUIPE")) continue;
    const col = (...labels: string[]) => head.findIndex((h) => labels.includes(h));
    const at = { rank: 0, name: col("EQUIPE"), pts: col("PTS"), played: col("J"), won: col("G"), drawn: col("N"), lost: col("P"), forfeits: col("F", "F/P"), goalsFor: col("BUT+"), goalsAgainst: col("BUT-"), diff: col("DIFF") };
    if (Object.values(at).some((i) => i < 0)) return null;
    const out: FsgtRankingRow[] = [];
    for (const cells of rows.slice(1)) {
      if (!cells.some(Boolean)) continue;
      const n = (i: number) => (/^[+-]?\d+$/.test(cells[i] ?? "") ? Number(cells[i]) : NaN);
      const row = { rank: n(at.rank), name: cells[at.name] ?? "", pts: n(at.pts), played: n(at.played), won: n(at.won), drawn: n(at.drawn), lost: n(at.lost), forfeits: n(at.forfeits), goalsFor: n(at.goalsFor), goalsAgainst: n(at.goalsAgainst), diff: n(at.diff) };
      if (!row.name || Object.values(row).some((v) => typeof v === "number" && Number.isNaN(v))) return null;
      out.push(row);
    }
    return out.length ? out : null;
  }
  return null;
}

// The calendar page (ids on team links) or the archive page (names only). Null when no line is readable.
export function parseFsgtPage(html: string): FsgtPage | null {
  const title = text(/<strong>([\s\S]*?)<\/strong>/.exec(html)?.[1] ?? "");
  const lines: FsgtLine[] = [];
  let journee = 0;
  const pieces = /JOURNEE\s+N[^0-9<]{0,8}(\d+)|<table[^>]*id="AutoNumber1"[^>]*>[\s\S]*?<\/table>/gi;
  for (const piece of html.matchAll(pieces)) {
    if (piece[1]) {
      journee = Number(piece[1]);
      continue;
    }
    const cells = [...piece[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    if (cells.length < 6 || !journee) continue;
    const date = isoDate(text(cells[1]));
    if (!date) continue;
    const home = side(cells[2]);
    const away = side(cells[4]);
    if (!home.name || !away.name) continue;
    if (isRest(home) || isRest(away)) {
      if (!(isRest(home) && isRest(away))) lines.push({ kind: "rest", journee, date, team: isRest(home) ? away : home });
      continue;
    }
    const last = text(cells[5]);
    const score = parseScore(last);
    const field = score ? null : parseField(last);
    lines.push({
      kind: "game",
      journee,
      date,
      home,
      away,
      time: field?.time ?? null,
      fieldName: field?.name ?? null,
      fieldAddress: field?.address ?? null,
      score: score ? { home: score.home, away: score.away } : null,
      forfeit: score?.forfeit ?? null,
      postponed: /^report/i.test(last),
    });
  }
  return lines.length ? { title, lines, ranking: parseRanking(html) } : null;
}

// The key of a name in the relation table: its scope and the name in lower case.
export const aliasKey = (scope: "team" | "field", name: string) => `${scope}:name:${name.toLowerCase().replace(/\s+/g, " ").trim()}`;

export const fsgtUrl = (group: string, isPast: boolean) =>
  `https://www.footfsgtidf.org/${isPast ? "archive_cal.php" : "calendriers.php"}?g=${encodeURIComponent(group)}`;

export type FsgtAnswers = {
  // Keyed by the name key of the FSGT name: "team:<id>", "opp:<id>", "new" or "skip" for a team; a Field id or "new" for a Field.
  teams: Record<string, string>;
  fields: Record<string, string>;
  // The names the Admin ticked as the association's Teams (past Tournaments only); null before that question.
  ticked: string[] | null;
};

export const noAnswers: FsgtAnswers = { teams: {}, fields: {}, ticked: null };

export type FsgtAlias = { alias: string; name: string; fsgtId: string | null; kind: FsgtAliasKind; recordId: string };

// What the app knows before an update. The Fixtures are those of the Tournament.
export type FsgtKnown = {
  seasonId: string;
  isPast: boolean;
  aliases: FsgtAlias[];
  teams: { id: string; name: string; seasonId: string; format: "five" | "seven" }[];
  opponents: { id: string; name: string }[];
  fields: { id: string; name: string }[];
  fixtures: { id: string; teamId: string; opponentId: string; isHome: boolean }[];
};

type Result = { ourScore: number | null; theirScore: number | null; forfeit: "us" | "them" | null };
export type NewFixture = Result & { id: string; teamId: string; opponentId: string; fieldId: string | null; date: string; kickoff: string | null; isHome: boolean; journee: number };
// A typed score is overwritten, a score is never cleared, and the status and the note stay as the Admin left them.
export type FixtureChange = Partial<Result> & { date: string; journee: number; kickoff?: string; fieldId?: string };

export type FsgtPlan = {
  // New records and aliases. They are kept even when a question stops the update.
  teams: { id: string; name: string }[];
  opponents: { id: string; name: string; archived: boolean }[];
  fields: { id: string; name: string; address: string }[];
  aliases: FsgtAlias[];
  aliasIds: { alias: string; fsgtId: string }[];
  // The Fixtures, the rest weeks, the Other Games and the FSGT Ranking; null when a question stops the update.
  update: {
    newFixtures: NewFixture[];
    changedFixtures: { id: string; set: FixtureChange }[];
    rests: { journee: number; teamId: string; date: string }[];
    otherGames: OtherGame[];
    ranking: RankingEntry[];
  } | null;
  outcome:
    | { status: "done"; games: number }
    | { status: "ticks"; names: { key: string; name: string }[] }
    | { status: "ask"; teams: { key: string; name: string }[]; fields: { key: string; name: string }[]; defaultTeam: "new" | "skip" };
};

export type FsgtPlanPage = { lines: FsgtLine[]; ranking: FsgtRankingRow[] };

type Hit = { kind: FsgtAliasKind; recordId: string };

// The plan step of an update: what must change and what to ask the Admin. It reads no database and writes nothing.
export function planFsgtUpdate(page: FsgtPlanPage, known: FsgtKnown, answers: FsgtAnswers = noAnswers, newId: () => string = () => crypto.randomUUID()): FsgtPlan {
  const plan: FsgtPlan = { teams: [], opponents: [], fields: [], aliases: [], aliasIds: [], update: null, outcome: { status: "done", games: 0 } };
  const { lines } = page;
  const lower = (s: string) => s.toLowerCase();
  const sameName = <T extends { name: string }>(rows: T[], name: string) => rows.find((x) => lower(x.name) === lower(name));
  // The answer "new" looks for the stored name as the database lowers it: letters A to Z only.
  const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const sameStoredName = <T extends { name: string }>(rows: T[], name: string) => rows.find((x) => asciiLower(x.name) === lower(name));
  const byKey = new Map(known.aliases.map((a) => [a.alias, { ...a }]));
  const byId = new Map([...byKey.values()].filter((a) => a.fsgtId && a.alias.startsWith("team:")).map((a) => [a.fsgtId!, a]));
  const teams = [...known.teams];
  const opponents = [...known.opponents];
  const fields = [...known.fields];
  const sevenOfSeason = () => teams.filter((x) => x.seasonId === known.seasonId && x.format === "seven");

  // Finds what an FSGT name stands for. The id of a live page comes first, then the name.
  const rowOf = (side: FsgtSide) => (side.id ? byId.get(side.id) : undefined) ?? byKey.get(aliasKey("team", side.name));
  const team = (side: FsgtSide): Hit | null => {
    const row = rowOf(side);
    if (!row) return null;
    if (row.kind !== "team") return { kind: row.kind, recordId: row.recordId };
    const record = teams.find((x) => x.id === row.recordId);
    if (!record) return null;
    if (record.seasonId === known.seasonId) return { kind: "team", recordId: record.id };
    // A Team of another Season stands for the Team of this Season that has the same name.
    const same = sameName(sevenOfSeason(), record.name);
    return same ? { kind: "team", recordId: same.id } : null;
  };
  const field = (name: string): string | null => {
    const row = byKey.get(aliasKey("field", name));
    return row && fields.some((f) => f.id === row.recordId) ? row.recordId : null;
  };
  const remember = (scope: "team" | "field", name: string, fsgtId: string | null, kind: FsgtAliasKind, recordId: string) => {
    const alias = aliasKey(scope, name);
    const row = byKey.get(alias);
    if (row) {
      if (fsgtId && !row.fsgtId) {
        row.fsgtId = fsgtId;
        if (!plan.aliases.includes(row)) plan.aliasIds.push({ alias, fsgtId });
        if (scope === "team") byId.set(fsgtId, row);
      }
      return;
    }
    const added = { alias, name, fsgtId, kind, recordId };
    plan.aliases.push(added);
    byKey.set(alias, added);
    if (fsgtId && scope === "team") byId.set(fsgtId, added);
  };
  const rememberTeam = (side: FsgtSide, hit: Hit) => remember("team", side.name, side.id, hit.kind, hit.recordId);
  const opponentNamed = (name: string, archived: boolean, find = sameName) => {
    const same = find(opponents, name);
    if (same) return same.id;
    const opponent = { id: newId(), name, archived };
    plan.opponents.push(opponent);
    opponents.push(opponent);
    return opponent.id;
  };

  const nameKey = (side: FsgtSide) => aliasKey("team", side.name);
  const sideByKey = new Map<string, FsgtSide>();
  for (const l of lines) for (const side of l.kind === "rest" ? [l.team] : [l.home, l.away]) sideByKey.set(nameKey(side), side);
  const sides = [...sideByKey.values()];
  // A known id with a new name, or a known name with a new id, joins the same record without a question.
  for (const side of sides) {
    const row = rowOf(side);
    if (row) remember("team", side.name, side.id, row.kind, row.recordId);
  }

  if (known.isPast) {
    const unknown = sides.filter((side) => !team(side));
    if (unknown.length && !answers.ticked) return { ...plan, outcome: { status: "ticks", names: unknown.map((side) => ({ key: nameKey(side), name: side.name })) } };
    for (const side of unknown) {
      if (answers.ticked!.includes(nameKey(side))) {
        let id = sameName(sevenOfSeason(), side.name)?.id;
        if (!id) {
          id = newId();
          plan.teams.push({ id, name: side.name });
          teams.push({ id, name: side.name, seasonId: known.seasonId, format: "seven" });
        }
        rememberTeam(side, { kind: "team", recordId: id });
      } else rememberTeam(side, { kind: "opponent", recordId: opponentNamed(side.name, true) });
    }
  } else {
    for (const side of sides) {
      if (team(side)) continue;
      const answer = answers.teams[nameKey(side)];
      if (!answer || answer === "skip") continue;
      if (answer.startsWith("team:")) {
        const id = answer.slice(5);
        if (teams.some((x) => x.id === id && x.format === "seven")) rememberTeam(side, { kind: "team", recordId: id });
      } else if (answer.startsWith("opp:")) {
        const id = answer.slice(4);
        if (opponents.some((x) => x.id === id)) rememberTeam(side, { kind: "opponent", recordId: id });
      } else if (answer === "new") rememberTeam(side, { kind: "opponent", recordId: opponentNamed(side.name, false, sameStoredName) });
    }
    // The names still unclear. When no side is one of our Teams yet, every name is asked once;
    // then only the clubs and Fields of the lines that have one of our Teams.
    const hasTeam = sides.some((side) => team(side)?.kind === "team");
    const teamsAsked = new Map<string, FsgtSide>();
    const fieldsAsked = new Map<string, { name: string }>();
    // The address of a Field name is the one of its last line on the page.
    const addressOf = new Map(lines.flatMap((l) => (l.kind === "game" && l.fieldName ? [[aliasKey("field", l.fieldName), l.fieldAddress ?? l.fieldName] as const] : [])));
    for (const l of lines) {
      if (l.kind === "rest") {
        if (!hasTeam && !team(l.team)) teamsAsked.set(nameKey(l.team), l.team);
        continue;
      }
      const home = team(l.home);
      const away = team(l.away);
      const ours = home?.kind === "team" || away?.kind === "team";
      if (hasTeam && !ours) continue;
      if (!home) teamsAsked.set(nameKey(l.home), l.home);
      if (!away) teamsAsked.set(nameKey(l.away), l.away);
      if (ours && l.fieldName && !field(l.fieldName)) fieldsAsked.set(aliasKey("field", l.fieldName), { name: l.fieldName });
    }
    for (const [key, asked] of fieldsAsked) {
      const answer = answers.fields[key];
      if (!answer) continue;
      let id = answer === "new" ? sameStoredName(fields, asked.name)?.id : fields.find((f) => f.id === answer)?.id;
      if (!id && answer === "new") {
        id = newId();
        plan.fields.push({ id, name: asked.name, address: addressOf.get(key) ?? asked.name });
      }
      if (!id) continue;
      if (!fields.some((f) => f.id === id)) fields.push({ id, name: asked.name });
      remember("field", asked.name, null, "field", id);
    }
    const open = [...fieldsAsked.values()].filter((f) => !field(f.name));
    if (teamsAsked.size || open.length) {
      return {
        ...plan,
        outcome: {
          status: "ask",
          teams: [...teamsAsked.values()].map((side) => ({ key: nameKey(side), name: side.name })),
          fields: open.map((f) => ({ key: aliasKey("field", f.name), name: f.name })),
          defaultTeam: hasTeam ? "new" : "skip",
        },
      };
    }
  }

  let games = 0;
  const newFixtures: NewFixture[] = [];
  const changedFixtures: { id: string; set: FixtureChange }[] = [];
  const rests: { journee: number; teamId: string; date: string }[] = [];
  const otherGames: OtherGame[] = [];
  const opponentOf = (side: FsgtSide) => {
    const hit = team(side);
    return hit?.kind === "opponent" ? hit.recordId : null;
  };
  for (const line of lines) {
    if (line.kind === "rest") {
      const hit = team(line.team);
      if (hit?.kind === "team") rests.push({ journee: line.journee, teamId: hit.recordId, date: line.date });
      continue;
    }
    const home = team(line.home);
    const away = team(line.away);
    const homeOurs = home?.kind === "team";
    const awayOurs = away?.kind === "team";
    // Other Games: a name that matches no Opponent stays plain text.
    if (!homeOurs && !awayOurs) {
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
    if (homeOurs === awayOurs) continue;
    const ours = homeOurs ? home : away;
    const other = homeOurs ? away : home;
    if (!ours || other?.kind !== "opponent") continue;
    const fieldId = line.fieldName ? field(line.fieldName) : null;
    const result: Result = {
      ourScore: line.score ? (homeOurs ? line.score.home : line.score.away) : null,
      theirScore: line.score ? (homeOurs ? line.score.away : line.score.home) : null,
      forfeit: line.forfeit ? ((line.forfeit === "home") === homeOurs ? "us" : "them") : null,
    };
    const set: FixtureChange = { date: line.date, journee: line.journee, ...(line.time ? { kickoff: line.time } : {}), ...(fieldId ? { fieldId } : {}), ...(line.score ? result : {}) };
    const same = (f: { teamId: string; opponentId: string; isHome: boolean }) => f.teamId === ours.recordId && f.opponentId === other.recordId && f.isHome === homeOurs;
    const existing = known.fixtures.find(same);
    const planned = newFixtures.find(same);
    if (existing) changedFixtures.push({ id: existing.id, set });
    else if (planned) Object.assign(planned, set);
    else newFixtures.push({ id: newId(), teamId: ours.recordId, opponentId: other.recordId, fieldId, date: line.date, kickoff: line.time, isHome: homeOurs, journee: line.journee, ...result });
    games++;
  }
  const ranking: RankingEntry[] = page.ranking.map((row) => {
    const hit = team({ id: null, name: row.name });
    return { ...row, ref: hit ? { kind: hit.kind === "team" ? "team" : "opponent", id: hit.recordId } : null };
  });
  return { ...plan, update: { newFixtures, changedFixtures, rests, otherGames, ranking }, outcome: { status: "done", games } };
}
