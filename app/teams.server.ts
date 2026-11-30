import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { shortNames } from "./adherents";
import { FORMATS, memberships, people, seasons, teamPlayers, teams, type Format } from "./db/schema";
import { parseKit } from "./kits";
import { activeMembership } from "./memberships.server";
import type { NavAccess } from "./panel";

export type TeamError = "teamName" | "teamFormat" | "teamNotFound" | "teamColours" | "captainNoMembership" | "captainSame" | "captainFive" | "captainFull" | "playerNoMembership" | "notInTeam";


async function currentSeasonId(d1: D1Database) {
  const [s] = await drizzle(d1).select({ id: seasons.id }).from(seasons).where(eq(seasons.isCurrent, true));
  return s?.id ?? null;
}

async function hasMembership(d1: D1Database, personId: string, seasonId: string) {
  const rows = await drizzle(d1)
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.personId, personId), eq(memberships.seasonId, seasonId)));
  return rows.length > 0;
}

function parseName(name: string) {
  return name.trim();
}

export async function createTeam(
  d1: D1Database,
  input: { name: string; format: string },
  forSeasonId?: string,
): Promise<{ id: string } | { error: TeamError }> {
  const name = parseName(input.name);
  if (!name) return { error: "teamName" };
  if (!(FORMATS as readonly string[]).includes(input.format)) return { error: "teamFormat" };
  const seasonId = forSeasonId ?? (await currentSeasonId(d1));
  if (!seasonId) return { error: "teamNotFound" };
  const [season] = await drizzle(d1).select({ id: seasons.id }).from(seasons).where(and(eq(seasons.id, seasonId), or(eq(seasons.isCurrent, true), eq(seasons.isDraft, true))));
  if (!season) return { error: "teamNotFound" };
  const id = crypto.randomUUID();
  await drizzle(d1).insert(teams).values({ id, seasonId, name, format: input.format as Format });
  return { id };
}

export async function renameTeam(d1: D1Database, id: string, name: string): Promise<{ error?: TeamError }> {
  const clean = parseName(name);
  if (!clean) return { error: "teamName" };
  await drizzle(d1).update(teams).set({ name: clean }).where(eq(teams.id, id));
  return {};
}

// A 5-a-side Team has one colour and no away kit. A 7-a-side Team has a home and an away kit.
export async function setTeamKits(d1: D1Database, id: string, input: { home: string[]; away: string[] }): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const [team] = await db.select({ format: teams.format }).from(teams).where(eq(teams.id, id));
  if (!team) return { error: "teamNotFound" };
  const five = team.format === "five";
  const kitHome = parseKit(input.home, five ? 1 : 3);
  const kitAway = parseKit(input.away, five ? 0 : 3);
  if (kitHome === "invalid" || kitAway === "invalid") return { error: "teamColours" };
  await db.update(teams).set({ kitHome, kitAway }).where(eq(teams.id, id));
  return {};
}

export async function removeTeam(d1: D1Database, id: string) {
  const db = drizzle(d1);
  await db.delete(teamPlayers).where(eq(teamPlayers.teamId, id));
  await db.delete(teams).where(eq(teams.id, id));
}

const isCaptain = (personId: string) => or(eq(teams.captainId, personId), eq(teams.captain2Id, personId));

function captainsOf(t: { captainId: string | null; captain2Id: string | null }) {
  return [t.captainId, t.captain2Id].filter((id): id is string => id !== null);
}

// The Captains of a Team, first one first. A hole is closed: the second Captain moves up.
async function saveCaptains(d1: D1Database, teamId: string, ids: string[]) {
  await drizzle(d1).update(teams).set({ captainId: ids[0] ?? null, captain2Id: ids[1] ?? null }).where(eq(teams.id, teamId));
}

export async function setCaptain(d1: D1Database, teamId: string, personId: string | null): Promise<{ error?: TeamError }> {
  const [team] = await drizzle(d1).select().from(teams).where(eq(teams.id, teamId));
  if (!team) return { error: "teamNotFound" };
  if (personId && personId === team.captain2Id) return { error: "captainSame" };
  if (personId && !(await hasMembership(d1, personId, team.seasonId))) return { error: "captainNoMembership" };
  await saveCaptains(d1, teamId, [personId, team.captain2Id].filter((id): id is string => id !== null));
  return {};
}

// Only a 7-a-side Team has a second Captain, and it is another person than the first.
export async function setSecondCaptain(d1: D1Database, teamId: string, personId: string | null): Promise<{ error?: TeamError }> {
  const [team] = await drizzle(d1).select().from(teams).where(eq(teams.id, teamId));
  if (!team) return { error: "teamNotFound" };
  if (personId) {
    if (team.format !== "seven") return { error: "captainFive" };
    if (personId === team.captainId) return { error: "captainSame" };
    if (!(await hasMembership(d1, personId, team.seasonId))) return { error: "captainNoMembership" };
  }
  await saveCaptains(d1, teamId, [team.captainId, personId].filter((id): id is string => id !== null));
  return {};
}

export async function setPlayers(d1: D1Database, teamId: string, personIds: string[]): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) return { error: "teamNotFound" };
  const ids = [...new Set(personIds)];
  if (ids.length) {
    const ok = await db
      .select({ id: memberships.personId })
      .from(memberships)
      .where(and(eq(memberships.seasonId, team.seasonId), inArray(memberships.personId, ids)));
    if (ok.length !== ids.length) return { error: "playerNoMembership" };
  }
  await db.delete(teamPlayers).where(eq(teamPlayers.teamId, teamId));
  if (ids.length) await db.insert(teamPlayers).values(ids.map((personId) => ({ teamId, personId })));
  // Every Captain plays in the Team: a Captain removed from the players stops being Captain.
  const kept = captainsOf(team).filter((id) => ids.includes(id));
  if (kept.length !== captainsOf(team).length) await saveCaptains(d1, teamId, kept);
  return {};
}

// Puts a person in one Team of a format for a Season, or in none (the pool). A person is in one Team per format:
// they leave their other Teams of that format, and stop being Captain there.
export async function assignPlayer(
  d1: D1Database,
  input: { seasonId: string; format: Format; personId: string; teamId: string | null },
): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const list = await db.select().from(teams).where(and(eq(teams.seasonId, input.seasonId), eq(teams.format, input.format)));
  const target = input.teamId ? list.find((t) => t.id === input.teamId) : null;
  if (input.teamId && !target) return { error: "teamNotFound" };
  if (target && !(await hasMembership(d1, input.personId, input.seasonId))) return { error: "playerNoMembership" };
  const ids = list.map((t) => t.id);
  if (ids.length) await db.delete(teamPlayers).where(and(inArray(teamPlayers.teamId, ids), eq(teamPlayers.personId, input.personId)));
  for (const t of list) {
    const kept = captainsOf(t).filter((id) => id !== input.personId);
    if (kept.length !== captainsOf(t).length) await saveCaptains(d1, t.id, kept);
  }
  if (target) await db.insert(teamPlayers).values({ teamId: target.id, personId: input.personId });
  return {};
}

// "C" on a person's row: names them Captain, or removes them. A 5-a-side Team has one Captain, so a new one replaces
// the old; a 7-a-side Team has two, and a third is refused.
export async function toggleCaptain(d1: D1Database, teamId: string, personId: string): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) return { error: "teamNotFound" };
  const current = captainsOf(team);
  if (current.includes(personId)) {
    await saveCaptains(d1, teamId, current.filter((id) => id !== personId));
    return {};
  }
  const [player] = await db.select().from(teamPlayers).where(and(eq(teamPlayers.teamId, teamId), eq(teamPlayers.personId, personId)));
  if (!player) return { error: "notInTeam" };
  if (team.format === "five") {
    await saveCaptains(d1, teamId, [personId]);
    return {};
  }
  if (current.length >= 2) return { error: "captainFull" };
  await saveCaptains(d1, teamId, [...current, personId]);
  return {};
}


// One save for the whole Team page: name, colours, players and Captains. Nothing is written when a check fails.
export async function saveTeam(
  d1: D1Database,
  id: string,
  input: { name: string; kitHome: string[]; kitAway: string[]; playerIds: string[]; captainIds: string[] },
): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const [team] = await db.select().from(teams).where(eq(teams.id, id));
  if (!team) return { error: "teamNotFound" };
  const name = parseName(input.name);
  if (!name) return { error: "teamName" };
  const five = team.format === "five";
  const kitHome = parseKit(input.kitHome, five ? 1 : 3);
  const kitAway = parseKit(input.kitAway, five ? 0 : 3);
  if (kitHome === "invalid" || kitAway === "invalid") return { error: "teamColours" };
  const captains = [...new Set(input.captainIds)];
  if (captains.length > (five ? 1 : 2)) return { error: "captainFull" };
  const played = await setPlayers(d1, id, input.playerIds);
  if (played.error) return played;
  const kept = captains.filter((c) => input.playerIds.includes(c));
  await db.update(teams).set({ name, kitHome, kitAway, captainId: kept[0] ?? null, captain2Id: kept[1] ?? null }).where(eq(teams.id, id));
  return {};
}

// Everything the admin Team page needs: the Team, its Season, its players, and the people who could join it
// with the other Teams they play in this Season.
export async function getAdminTeam(d1: D1Database, id: string) {
  const db = drizzle(d1);
  const [team] = await db.select().from(teams).where(eq(teams.id, id));
  if (!team) return null;
  const [season] = await db.select({ name: seasons.name }).from(seasons).where(eq(seasons.id, team.seasonId));
  const rows = await db
    .select({ id: people.id, firstName: people.firstName, surname: people.surname, phone: people.phone })
    .from(memberships)
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(eq(memberships.seasonId, team.seasonId))
    .orderBy(asc(people.surname), asc(people.firstName));
  const links = await db
    .select({ personId: teamPlayers.personId, name: teams.name })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .where(and(eq(teams.seasonId, team.seasonId), ne(teams.id, id)))
    .orderBy(asc(teams.name));
  const members = rows.map((m) => ({ ...m, otherTeams: links.filter((l) => l.personId === m.id).map((l) => l.name) }));
  const players = await db.select({ id: teamPlayers.personId }).from(teamPlayers).where(eq(teamPlayers.teamId, id));
  // A Captain plays in the Team, even if an old row says otherwise.
  const playerIds = [...new Set([...players.map((p) => p.id), ...captainsOf(team)])];
  return { team, seasonName: season?.name ?? team.seasonId, members, playerIds, captainIds: captainsOf(team) };
}

export type AdminTeam = typeof teams.$inferSelect & { past: boolean; captains: string[]; playerCount: number };

// Teams of one Season (the current one by default), with their Captains and player count. Past Seasons
// are left out unless `includePast`. A Draft Season has its own list, asked for by id.
export async function listAdminTeams(d1: D1Database, forSeasonId?: string, includePast = false): Promise<AdminTeam[]> {
  const db = drizzle(d1);
  const rows = await db
    .select({ team: teams, current: seasons.isCurrent, draft: seasons.isDraft })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .orderBy(asc(teams.name));
  const shown = rows.filter((r) => !r.team.archived && (forSeasonId ? r.team.seasonId === forSeasonId : r.current || (includePast && !r.draft)));
  if (!shown.length) return [];
  const ids = shown.map((r) => r.team.id);
  const captainIds = shown.flatMap((r) => captainsOf(r.team));
  const holders = captainIds.length ? await db.select({ id: people.id, firstName: people.firstName, surname: people.surname }).from(people).where(inArray(people.id, captainIds)) : [];
  const names = new Map(holders.map((p) => [p.id, `${p.surname.toLocaleUpperCase()} ${p.firstName}`]));
  const counts = new Map<string, number>();
  for (const l of await db.select({ teamId: teamPlayers.teamId }).from(teamPlayers).where(inArray(teamPlayers.teamId, ids))) counts.set(l.teamId, (counts.get(l.teamId) ?? 0) + 1);
  return shown.map((r) => ({
    ...r.team,
    past: !r.current && !r.draft,
    captains: captainsOf(r.team).map((id) => names.get(id)!),
    playerCount: counts.get(r.team.id) ?? 0,
  }));
}

// The Seasons a Team can be created in.
export async function listTeamSeasons(d1: D1Database) {
  return drizzle(d1).select({ id: seasons.id, name: seasons.name, isCurrent: seasons.isCurrent }).from(seasons).where(or(eq(seasons.isCurrent, true), eq(seasons.isDraft, true))).orderBy(asc(seasons.startDate));
}

// Who the viewer may see the full phone number of: a 5-a-side Captain gets the other 5-a-side
// Captains and the players of their own 5-a-side Teams, and nobody else.
export async function phonesVisibleTo(d1: D1Database, viewerId: string): Promise<Set<string>> {
  const db = drizzle(d1);
  const fiveTeams = await db
    .select({ id: teams.id, captainId: teams.captainId })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(eq(seasons.isCurrent, true), eq(teams.format, "five")));
  const own = fiveTeams.filter((t) => t.captainId === viewerId).map((t) => t.id);
  if (!own.length) return new Set();
  const visible = new Set<string>();
  for (const t of fiveTeams) if (t.captainId) visible.add(t.captainId);
  const players = await db.select({ id: teamPlayers.personId }).from(teamPlayers).where(inArray(teamPlayers.teamId, own));
  for (const p of players) visible.add(p.id);
  visible.delete(viewerId);
  return visible;
}

// Teams of the current Season with their players and Captain, in short form. A person counts only
// while their Membership is active. Phone numbers are given only for the ids in `phoneOf`.
async function currentTeams(d1: D1Database, today: string) {
  const db = drizzle(d1);
  const list = await db
    .select({ id: teams.id, name: teams.name, format: teams.format, captainId: teams.captainId, captain2Id: teams.captain2Id, seasonId: teams.seasonId, kitHome: teams.kitHome, kitAway: teams.kitAway })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(eq(seasons.isCurrent, true))
    .orderBy(asc(teams.name));
  const members = await db
    .select({ person: people })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(and(eq(seasons.isCurrent, true), activeMembership(today)));
  const byId = new Map(members.map((m) => [m.person.id, m.person]));
  const names = shortNames(members.map((m) => m.person));
  const links = await db.select().from(teamPlayers);
  return { list, byId, names, links };
}

export type TeamSummary = {
  id: string;
  name: string;
  format: Format;
  kitHome: string[] | null;
  kitAway: string[] | null;
  captain: { id: string; name: string } | null;
  secondCaptain: { id: string; name: string } | null;
  players: { id: string; name: string }[];
};

function summarise(c: Awaited<ReturnType<typeof currentTeams>>): TeamSummary[] {
  const person = (id: string | null) => (id && c.byId.has(id) ? { id, name: c.names.get(id)! } : null);
  return c.list.map((t) => ({
    id: t.id,
    name: t.name,
    format: t.format,
    kitHome: t.kitHome,
    kitAway: t.kitAway,
    captain: person(t.captainId),
    secondCaptain: person(t.captain2Id),
    players: c.links
      .filter((l) => l.teamId === t.id)
      .map((l) => person(l.personId))
      .filter((p) => p !== null)
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export async function listTeams(d1: D1Database, today: string) {
  return summarise(await currentTeams(d1, today));
}

// Full phone numbers only for the people `viewerId` may see them of.
// Admins and the Captain of the Team see every phone on its page.
export async function getTeamPage(d1: D1Database, today: string, id: string, viewerId: string, isAdmin = false) {
  const c = await currentTeams(d1, today);
  const team = summarise(c).find((t) => t.id === id);
  if (!team) return null;
  const captains = [team.captain, team.secondCaptain].filter((p) => p !== null);
  const all = isAdmin || captains.some((p) => p.id === viewerId);
  const visible = all ? new Set([...captains.map((p) => p.id), ...team.players.map((p) => p.id)]) : await phonesVisibleTo(d1, viewerId);
  const [season] = await drizzle(d1).select({ name: seasons.name }).from(seasons).where(eq(seasons.id, c.list.find((t) => t.id === id)!.seasonId));
  const withPhone = <P extends { id: string }>(p: P) => ({ ...p, phone: visible.has(p.id) ? (c.byId.get(p.id)!.phone ?? null) : null });
  return { ...team, season: season.name, captain: team.captain && withPhone(team.captain), secondCaptain: team.secondCaptain && withPhone(team.secondCaptain), players: team.players.map(withPhone) };
}

// The names of the current Teams of each person (as player or Captain).
export async function teamNamesByPerson(d1: D1Database, today: string): Promise<Map<string, string[]>> {
  const c = await currentTeams(d1, today);
  const result = new Map<string, string[]>();
  const add = (personId: string | null, name: string) => {
    if (!personId) return;
    result.set(personId, [...(result.get(personId) ?? []), name]);
  };
  for (const t of c.list) for (const id of captainsOf(t)) add(id, t.name);
  for (const l of c.links) {
    const t = c.list.find((x) => x.id === l.teamId);
    if (t && !captainsOf(t).includes(l.personId)) add(l.personId, t.name);
  }
  return result;
}


export async function isSevenCaptain(d1: D1Database, personId: string): Promise<boolean> {
  const rows = await drizzle(d1)
    .select({ id: teams.id })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(eq(seasons.isCurrent, true), eq(teams.format, "seven"), isCaptain(personId)));
  return rows.length > 0;
}

export type RoleLabel =
  | { kind: "admin" }
  | { kind: "captain"; teams: { format: Format; name: string }[] }
  | { kind: "free" };

// What the navbar shows under a signed-in person's name. A player who is not Captain gets nothing.
export async function roleLabel(d1: D1Database, personId: string, isAdmin: boolean): Promise<RoleLabel | null> {
  if (isAdmin) return { kind: "admin" };
  const db = drizzle(d1);
  const current = eq(seasons.isCurrent, true);
  const captained = await db
    .select({ format: teams.format, name: teams.name })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(current, isCaptain(personId)))
    .orderBy(asc(teams.format), asc(teams.name));
  if (captained.length) return { kind: "captain", teams: captained };
  const playing = await db
    .select({ id: teams.id })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(current, eq(teamPlayers.personId, personId)));
  return playing.length ? null : { kind: "free" };
}

// Which sidebar links a person gets. Admins see every calendar; Licences are for 7-a-side Captains.
export async function navAccess(d1: D1Database, personId: string, isAdmin: boolean): Promise<NavAccess> {
  const db = drizzle(d1);
  const current = eq(seasons.isCurrent, true);
  const captained = await db
    .select({ format: teams.format })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(current, isCaptain(personId)));
  const playing = await db
    .select({ format: teams.format })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(current, eq(teamPlayers.personId, personId)));
  return {
    licences: captained.some((t) => t.format === "seven"),
    calendarFive: isAdmin || [...captained, ...playing].some((t) => t.format === "five"),
    calendarSeven: isAdmin || [...captained, ...playing].some((t) => t.format === "seven"),
  };
}
