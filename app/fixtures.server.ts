import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { buildCalendar, type CalendarEvent } from "./calendar";
import { parseKit } from "./kits";
import { FIXTURE_STATUSES, fields, fixtures, fsgtTournaments, opponentGroups, opponents, seasons, teams, type FixtureStatus } from "./db/schema";

export type FixtureError =
  | "fixtureTeam"
  | "fixtureDate"
  | "fixtureKickoff"
  | "fixtureOpponent"
  | "fixtureField"
  | "fixtureStatus"
  | "fixtureScore"
  | "fixtureNotFound"
  | "opponentName"
  | "opponentColours"
  | "opponentGroup"
  | "opponentSeason"
  | "opponentNotFound"
  | "opponentHasFixtures";

// Raw form values. An empty opponentId/fieldId means "add the new one named below".
export type FixtureInput = {
  date: string;
  kickoff: string;
  opponentId: string;
  newOpponent: string;
  isHome: boolean;
  fieldId: string;
  newFieldName: string;
  newFieldAddress: string;
  status: string;
  note: string;
  ourScore: string;
  theirScore: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const blank = (s: string) => (s.trim() === "" ? null : s.trim());

function parseScore(ours: string, theirs: string): { ours: number | null; theirs: number | null } | null {
  if (!ours.trim() && !theirs.trim()) return { ours: null, theirs: null };
  if (!/^\d{1,3}$/.test(ours.trim()) || !/^\d{1,3}$/.test(theirs.trim())) return null;
  return { ours: Number(ours), theirs: Number(theirs) };
}

async function resolveOpponent(d1: D1Database, input: FixtureInput): Promise<string | FixtureError> {
  const db = drizzle(d1);
  if (input.opponentId) {
    const [o] = await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.id, input.opponentId));
    return o ? o.id : "fixtureOpponent";
  }
  const name = input.newOpponent.trim();
  if (!name) return "fixtureOpponent";
  const [same] = await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.name, name));
  if (same) return same.id;
  const id = crypto.randomUUID();
  await db.insert(opponents).values({ id, name });
  return id;
}

async function resolveField(d1: D1Database, input: FixtureInput): Promise<string | FixtureError> {
  const db = drizzle(d1);
  if (input.fieldId) {
    const [f] = await db.select({ id: fields.id }).from(fields).where(eq(fields.id, input.fieldId));
    return f ? f.id : "fixtureField";
  }
  const name = input.newFieldName.trim();
  const address = input.newFieldAddress.trim();
  if (!name || !address) return "fixtureField";
  const id = crypto.randomUUID();
  await db.insert(fields).values({ id, name, address, isUsed: false });
  return id;
}

// Validates everything before it creates the Opponent or the away Field, so a refused Fixture leaves nothing behind.
async function toValues(d1: D1Database, input: FixtureInput) {
  const fail = (error: FixtureError) => ({ error });
  if (!DATE.test(input.date) || Number.isNaN(Date.parse(input.date))) return fail("fixtureDate");
  if (!TIME.test(input.kickoff)) return fail("fixtureKickoff");
  if (!(FIXTURE_STATUSES as readonly string[]).includes(input.status)) return fail("fixtureStatus");
  const score = parseScore(input.ourScore, input.theirScore);
  if (!score) return fail("fixtureScore");
  if (!input.opponentId && !input.newOpponent.trim()) return fail("fixtureOpponent");
  if (!input.fieldId && !(input.newFieldName.trim() && input.newFieldAddress.trim())) return fail("fixtureField");
  const opponentId = await resolveOpponent(d1, input);
  if (opponentId === "fixtureOpponent") return fail(opponentId);
  const fieldId = await resolveField(d1, input);
  if (fieldId === "fixtureField") return fail(fieldId);
  return {
    values: {
      opponentId,
      fieldId,
      date: input.date,
      kickoff: input.kickoff,
      isHome: input.isHome,
      status: input.status as FixtureStatus,
      note: blank(input.note),
      ourScore: score.ours,
      theirScore: score.theirs,
    },
  };
}

export async function createFixture(d1: D1Database, teamId: string, input: FixtureInput): Promise<{ id: string } | { error: FixtureError }> {
  const [team] = await drizzle(d1).select().from(teams).where(eq(teams.id, teamId));
  if (!team || team.format !== "seven") return { error: "fixtureTeam" };
  const parsed = await toValues(d1, input);
  if ("error" in parsed) return { error: parsed.error };
  const id = crypto.randomUUID();
  await drizzle(d1).insert(fixtures).values({ id, seasonId: team.seasonId, teamId, ...parsed.values });
  return { id };
}

export async function updateFixture(d1: D1Database, id: string, input: FixtureInput): Promise<{ error?: FixtureError }> {
  const [fixture] = await drizzle(d1).select({ id: fixtures.id, tournamentId: fixtures.tournamentId }).from(fixtures).where(eq(fixtures.id, id));
  if (!fixture) return { error: "fixtureNotFound" };
  const parsed = await toValues(d1, input);
  if ("error" in parsed) return { error: parsed.error };
  await drizzle(d1).update(fixtures).set(parsed.values).where(eq(fixtures.id, id));
  if (fixture.tournamentId) await drizzle(d1).update(fsgtTournaments).set({ updatedAt: new Date().toISOString() }).where(eq(fsgtTournaments.id, fixture.tournamentId));
  return {};
}

export async function getFixture(d1: D1Database, id: string) {
  const [fixture] = await drizzle(d1).select().from(fixtures).where(eq(fixtures.id, id));
  return fixture ?? null;
}

export async function getFixtureTeam(d1: D1Database, teamId: string) {
  const [team] = await drizzle(d1).select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.id, teamId), eq(teams.format, "seven")));
  return team ?? null;
}

// A cancelled or postponed Fixture stays in the list; the page marks it with its status.
export async function listTeamFixtures(d1: D1Database, teamId: string) {
  return drizzle(d1)
    .select({
      id: fixtures.id,
      date: fixtures.date,
      kickoff: fixtures.kickoff,
      isHome: fixtures.isHome,
      status: fixtures.status,
      note: fixtures.note,
      ourScore: fixtures.ourScore,
      theirScore: fixtures.theirScore,
      opponentId: fixtures.opponentId,
      opponent: opponents.name,
      field: fields.name,
    })
    .from(fixtures)
    .innerJoin(opponents, eq(opponents.id, fixtures.opponentId))
    .leftJoin(fields, eq(fields.id, fixtures.fieldId))
    .where(eq(fixtures.teamId, teamId))
    .orderBy(asc(fixtures.date), asc(fixtures.kickoff));
}

// Archived Opponents are left out unless asked for.
export async function listOpponents(d1: D1Database, includeArchived = false) {
  const db = drizzle(d1);
  const rows = await db.select().from(opponents).where(includeArchived ? undefined : eq(opponents.archived, false)).orderBy(asc(opponents.name));
  const counts = await db.select({ id: fixtures.opponentId, n: count() }).from(fixtures).groupBy(fixtures.opponentId);
  const byId = new Map(counts.map((c) => [c.id, c.n]));
  return rows.map((o) => ({ ...o, fixtureCount: byId.get(o.id) ?? 0 }));
}

export async function listAwayAndUsedFields(d1: D1Database) {
  return drizzle(d1).select({ id: fields.id, name: fields.name, isUsed: fields.isUsed }).from(fields).orderBy(asc(fields.name));
}

export async function renameOpponent(d1: D1Database, id: string, name: string): Promise<{ error?: FixtureError }> {
  const clean = name.trim();
  if (!clean) return { error: "opponentName" };
  const [row] = await drizzle(d1).update(opponents).set({ name: clean }).where(eq(opponents.id, id)).returning({ id: opponents.id });
  return row ? {} : { error: "opponentNotFound" };
}

export async function setOpponentKits(d1: D1Database, id: string, input: { home: string[]; away: string[] }): Promise<{ error?: FixtureError }> {
  const kitHome = parseKit(input.home);
  const kitAway = parseKit(input.away);
  if (kitHome === "invalid" || kitAway === "invalid") return { error: "opponentColours" };
  const [row] = await drizzle(d1).update(opponents).set({ kitHome, kitAway }).where(eq(opponents.id, id)).returning({ id: opponents.id });
  return row ? {} : { error: "opponentNotFound" };
}

export async function deleteOpponent(d1: D1Database, id: string): Promise<{ error?: FixtureError }> {
  const db = drizzle(d1);
  const [o] = await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.id, id));
  if (!o) return { error: "opponentNotFound" };
  const [{ n }] = await db.select({ n: count() }).from(fixtures).where(eq(fixtures.opponentId, id));
  if (n > 0) return { error: "opponentHasFixtures" };
  await db.delete(opponents).where(eq(opponents.id, id));
  return {};
}

// The Fixtures move to `keepId`, then `dropId` goes, in one batch.
export async function setOpponentArchived(d1: D1Database, id: string, archived: boolean): Promise<{ error?: FixtureError }> {
  const [row] = await drizzle(d1).update(opponents).set({ archived }).where(eq(opponents.id, id)).returning({ id: opponents.id });
  return row ? {} : { error: "opponentNotFound" };
}

// A group is a short label such as "B"; an empty one removes the group.
export async function setOpponentGroup(d1: D1Database, opponentId: string, seasonId: string, group: string): Promise<{ error?: FixtureError }> {
  const db = drizzle(d1);
  const name = group.trim();
  if (name.length > 3) return { error: "opponentGroup" };
  const [o] = await db.select({ id: opponents.id }).from(opponents).where(eq(opponents.id, opponentId));
  if (!o) return { error: "opponentNotFound" };
  const [s] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.id, seasonId));
  if (!s) return { error: "opponentSeason" };
  if (!name) await db.delete(opponentGroups).where(and(eq(opponentGroups.opponentId, opponentId), eq(opponentGroups.seasonId, seasonId)));
  else
    await db
      .insert(opponentGroups)
      .values({ opponentId, seasonId, name })
      .onConflictDoUpdate({ target: [opponentGroups.opponentId, opponentGroups.seasonId], set: { name } });
  return {};
}

// The record counts the Fixtures that have a score; a postponed or cancelled one has none.
// The Season blocks come newest first, each with its Fixtures in date order.
export async function getOpponentPage(d1: D1Database, id: string) {
  const db = drizzle(d1);
  const [opponent] = await db.select().from(opponents).where(eq(opponents.id, id));
  if (!opponent) return null;
  const rows = await db
    .select({
      id: fixtures.id,
      date: fixtures.date,
      kickoff: fixtures.kickoff,
      status: fixtures.status,
      ourScore: fixtures.ourScore,
      theirScore: fixtures.theirScore,
      field: fields.name,
      fieldId: fields.id,
      team: teams.name,
      seasonId: seasons.id,
      season: seasons.name,
    })
    .from(fixtures)
    .leftJoin(fields, eq(fields.id, fixtures.fieldId))
    .innerJoin(teams, eq(teams.id, fixtures.teamId))
    .innerJoin(seasons, eq(seasons.id, fixtures.seasonId))
    .where(eq(fixtures.opponentId, id))
    .orderBy(desc(seasons.startDate), asc(fixtures.date), asc(fixtures.kickoff));
  const groups = new Map((await db.select().from(opponentGroups).where(eq(opponentGroups.opponentId, id))).map((g) => [g.seasonId, g.name]));
  const record = { played: 0, wins: 0, draws: 0, losses: 0 };
  const seasonBlocks: { id: string; name: string; group: string | null; fixtures: typeof rows }[] = [];
  for (const row of rows) {
    if (row.ourScore !== null && row.theirScore !== null) {
      record.played += 1;
      if (row.ourScore > row.theirScore) record.wins += 1;
      else if (row.ourScore === row.theirScore) record.draws += 1;
      else record.losses += 1;
    }
    let block = seasonBlocks.at(-1);
    if (!block || block.id !== row.seasonId) {
      block = { id: row.seasonId, name: row.season, group: groups.get(row.seasonId) ?? null, fixtures: [] };
      seasonBlocks.push(block);
    }
    block.fixtures.push(row);
  }
  return { opponent, record, seasons: seasonBlocks };
}

// Made on first use, so Teams that exist already need no migration. The update cannot overwrite a token.
export async function teamCalendarToken(d1: D1Database, teamId: string): Promise<string | null> {
  const db = drizzle(d1);
  const [team] = await db.select({ token: teams.icalToken, format: teams.format }).from(teams).where(eq(teams.id, teamId));
  if (!team || team.format !== "seven") return null;
  if (team.token) return team.token;
  await db.update(teams).set({ icalToken: crypto.randomUUID() }).where(and(eq(teams.id, teamId), isNull(teams.icalToken)));
  const [made] = await db.select({ token: teams.icalToken }).from(teams).where(eq(teams.id, teamId));
  return made.token;
}

const STATUS_FR = { scheduled: "", postponed: "reporté", cancelled: "annulé" } as const;

// The Team's Fixtures. A postponed or cancelled one stays, marked in its title and its STATUS.
export async function getTeamFeed(d1: D1Database, token: string): Promise<string | null> {
  const db = drizzle(d1);
  const [team] = await db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.icalToken, token));
  if (!team) return null;
  const rows = await db
    .select({
      id: fixtures.id,
      date: fixtures.date,
      kickoff: fixtures.kickoff,
      isHome: fixtures.isHome,
      status: fixtures.status,
      note: fixtures.note,
      opponent: opponents.name,
      fieldName: fields.name,
      address: fields.address,
    })
    .from(fixtures)
    .innerJoin(opponents, eq(opponents.id, fixtures.opponentId))
    .leftJoin(fields, eq(fields.id, fixtures.fieldId))
    .where(eq(fixtures.teamId, team.id))
    .orderBy(asc(fixtures.date), asc(fixtures.kickoff));
  const events: CalendarEvent[] = rows.filter((f) => f.kickoff).map((f) => {
    const mark = STATUS_FR[f.status];
    return {
      uid: `fixture-${f.id}`,
      name: `${team.name} contre ${f.opponent}${mark ? ` (${mark})` : ""}`,
      date: f.date,
      startTime: f.kickoff!,
      fieldName: f.fieldName ?? "",
      address: f.address ?? "",
      url: null,
      status: f.status === "cancelled" ? "CANCELLED" : f.status === "postponed" ? "TENTATIVE" : "CONFIRMED",
      description: [f.isHome ? "Domicile" : "Extérieur", mark, f.status === "postponed" ? f.note : null].filter(Boolean).join(" - "),
    };
  });
  return buildCalendar(events);
}
