import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import {
  championnatCalendar,
  championnatCancelledDays,
  championnatFixtures,
  championnatPlans,
  championnatSlotChanges,
  championnatSlots,
  fields,
  seasons,
  teamPlayers,
  teams,
} from "./db/schema";
import { buildCalendar, isTime, type CalendarEvent } from "./calendar";
import { buildDays, byeDates, type DayView, generate, imbalances, isWednesday, slotsOn, teamCounts, wednesdaysBetween, type Game, type Imbalance } from "./championnat";
import type { View } from "./views.server";

export type ChampionnatError =
  | "championnatDates"
  | "championnatTeams"
  | "championnatTooManySlots"
  | "championnatPublished"
  | "championnatSlot"
  | "championnatChange"
  | "championnatNotPublished"
  | "championnatNothing"
  | "championnatFixture";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const BATCH = 50;

// The Season being prepared: the one that starts last, which is the Draft Season while there is one.
export async function resolveSeasonId(d1: D1Database, requested: string | null): Promise<string | null> {
  const db = drizzle(d1);
  if (requested) {
    const [s] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.id, requested));
    if (s) return s.id;
  }
  const [latest] = await db.select({ id: seasons.id }).from(seasons).orderBy(desc(seasons.startDate)).limit(1);
  return latest?.id ?? null;
}

async function isDraft(d1: D1Database, seasonId: string) {
  const [plan] = await drizzle(d1).select({ publishedAt: championnatPlans.publishedAt }).from(championnatPlans).where(eq(championnatPlans.seasonId, seasonId));
  return !plan?.publishedAt;
}

async function usable(d1: D1Database, fieldId: string) {
  const [f] = await drizzle(d1)
    .select({ id: fields.id })
    .from(fields)
    .where(and(eq(fields.id, fieldId), eq(fields.isUsed, true), eq(fields.fiveASide, true)));
  return Boolean(f);
}

export async function savePlan(d1: D1Database, seasonId: string, firstDate: string, lastDate: string): Promise<{ error?: ChampionnatError }> {
  if (!isWednesday(firstDate) || !isWednesday(lastDate) || firstDate > lastDate) return { error: "championnatDates" };
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  await drizzle(d1)
    .insert(championnatPlans)
    .values({ seasonId, firstDate, lastDate })
    .onConflictDoUpdate({ target: championnatPlans.seasonId, set: { firstDate, lastDate } });
  return {};
}

export async function addSlot(d1: D1Database, seasonId: string, fieldId: string, startTime: string): Promise<{ error?: ChampionnatError }> {
  if (!TIME.test(startTime) || !(await usable(d1, fieldId))) return { error: "championnatSlot" };
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  await drizzle(d1).insert(championnatSlots).values({ id: crypto.randomUUID(), seasonId, fieldId, startTime }).onConflictDoNothing();
  return {};
}

export async function removeSlot(d1: D1Database, seasonId: string, id: string): Promise<{ error?: ChampionnatError }> {
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  await drizzle(d1).delete(championnatSlots).where(and(eq(championnatSlots.id, id), eq(championnatSlots.seasonId, seasonId)));
  return {};
}

export type ChangeInput = { date: string; kind: string; slotId: string; fieldId: string; startTime: string };

export async function addChange(d1: D1Database, seasonId: string, input: ChangeInput): Promise<{ error?: ChampionnatError }> {
  const db = drizzle(d1);
  if (!isWednesday(input.date) || !["add", "remove", "change"].includes(input.kind)) return { error: "championnatChange" };
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  const kind = input.kind as "add" | "remove" | "change";
  if (kind !== "add") {
    const [slot] = await db
      .select({ id: championnatSlots.id })
      .from(championnatSlots)
      .where(and(eq(championnatSlots.id, input.slotId), eq(championnatSlots.seasonId, seasonId)));
    if (!slot) return { error: "championnatChange" };
  }
  if (kind !== "remove" && !(await usable(d1, input.fieldId))) return { error: "championnatChange" };
  if (kind === "add" && !TIME.test(input.startTime)) return { error: "championnatChange" };
  await db.insert(championnatSlotChanges).values({
    id: crypto.randomUUID(),
    seasonId,
    date: input.date,
    kind,
    slotId: kind === "add" ? null : input.slotId,
    fieldId: kind === "remove" ? null : input.fieldId,
    startTime: kind === "add" ? input.startTime : null,
  });
  return {};
}

export async function removeChange(d1: D1Database, seasonId: string, id: string): Promise<{ error?: ChampionnatError }> {
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  await drizzle(d1).delete(championnatSlotChanges).where(and(eq(championnatSlotChanges.id, id), eq(championnatSlotChanges.seasonId, seasonId)));
  return {};
}

async function loadInputs(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const [plan] = await db.select().from(championnatPlans).where(eq(championnatPlans.seasonId, seasonId));
  const fiveTeams = await db
    .select({ id: teams.id, name: teams.name, kit: teams.kitHome })
    .from(teams)
    .where(and(eq(teams.seasonId, seasonId), eq(teams.format, "five")))
    .orderBy(asc(teams.name), asc(teams.id));
  const slots = await db
    .select()
    .from(championnatSlots)
    .where(eq(championnatSlots.seasonId, seasonId))
    .orderBy(asc(championnatSlots.startTime), asc(championnatSlots.fieldId));
  const changes = await db.select().from(championnatSlotChanges).where(eq(championnatSlotChanges.seasonId, seasonId)).orderBy(asc(championnatSlotChanges.date));
  return { plan: plan ?? null, fiveTeams, slots, changes };
}

// Replaces the draft Fixtures; refused once the Fixtures are published.
export async function generateFixtures(d1: D1Database, seasonId: string): Promise<{ games?: number; error?: ChampionnatError }> {
  const { plan, fiveTeams, slots, changes } = await loadInputs(d1, seasonId);
  if (!plan) return { error: "championnatDates" };
  if (plan.publishedAt) return { error: "championnatPublished" };
  const days = wednesdaysBetween(plan.firstDate, plan.lastDate).map((date) => ({ date, slots: slotsOn(date, slots, changes) }));
  if (!days.some((d) => d.slots.length)) return { error: "championnatSlot" };
  const result = generate(fiveTeams.map((t) => t.id), days);
  if ("error" in result) return { error: result.error === "teams" ? "championnatTeams" : "championnatTooManySlots" };

  const db = drizzle(d1);
  const inserts = result.games.map((g) =>
    db.insert(championnatFixtures).values({ id: crypto.randomUUID(), seasonId, date: g.date, fieldId: g.fieldId, startTime: g.startTime, teamAId: g.teamA, teamBId: g.teamB }),
  );
  await db.batch([db.delete(championnatFixtures).where(eq(championnatFixtures.seasonId, seasonId))]);
  for (let i = 0; i < inserts.length; i += BATCH) {
    await db.batch(inserts.slice(i, i + BATCH) as unknown as [(typeof inserts)[number], ...(typeof inserts)[number][]]);
  }
  return { games: result.games.length };
}

export type Fixture = Game & { id: string };

async function loadGames(d1: D1Database, seasonId: string): Promise<Fixture[]> {
  const rows = await drizzle(d1)
    .select()
    .from(championnatFixtures)
    .where(eq(championnatFixtures.seasonId, seasonId))
    .orderBy(asc(championnatFixtures.date), asc(championnatFixtures.startTime), asc(championnatFixtures.fieldId));
  return rows.map((r) => ({ id: r.id, date: r.date, fieldId: r.fieldId, startTime: r.startTime, teamA: r.teamAId, teamB: r.teamBId }));
}

// The draft is for Admins only; everybody else gets the Fixtures once they are published.
export async function visibleFixtures(d1: D1Database, view: View | null, seasonId: string): Promise<Fixture[]> {
  if (view === "admin" || (view === "adherent" && !(await isDraft(d1, seasonId)))) return loadGames(d1, seasonId);
  return [];
}

export async function publishFixtures(d1: D1Database, seasonId: string): Promise<{ error?: ChampionnatError }> {
  if (!(await isDraft(d1, seasonId))) return { error: "championnatPublished" };
  if (!(await loadGames(d1, seasonId)).length) return { error: "championnatNothing" };
  await drizzle(d1).update(championnatPlans).set({ publishedAt: new Date().toISOString() }).where(eq(championnatPlans.seasonId, seasonId));
  return {};
}

async function fiveTeamIds(d1: D1Database, seasonId: string) {
  const rows = await drizzle(d1)
    .select({ id: teams.id })
    .from(teams)
    .where(and(eq(teams.seasonId, seasonId), eq(teams.format, "five")))
    .orderBy(asc(teams.name), asc(teams.id));
  return rows.map((r) => r.id);
}

// Warns, never blocks: the edit is already saved when the imbalances are worked out.
async function warnings(d1: D1Database, seasonId: string): Promise<Imbalance[]> {
  return imbalances(await fiveTeamIds(d1, seasonId), await loadGames(d1, seasonId));
}

type EditResult = { error?: ChampionnatError; warnings?: Imbalance[] };

// Edits are for published Fixtures; a draft is generated again instead.
async function editable(d1: D1Database, seasonId: string): Promise<ChampionnatError | null> {
  return (await isDraft(d1, seasonId)) ? "championnatNotPublished" : null;
}

export async function changeFixtureField(d1: D1Database, seasonId: string, id: string, fieldId: string): Promise<EditResult> {
  const error = await editable(d1, seasonId);
  if (error) return { error };
  if (!(await usable(d1, fieldId))) return { error: "championnatFixture" };
  const [row] = await drizzle(d1)
    .update(championnatFixtures)
    .set({ fieldId })
    .where(and(eq(championnatFixtures.id, id), eq(championnatFixtures.seasonId, seasonId)))
    .returning({ id: championnatFixtures.id });
  if (!row) return { error: "championnatFixture" };
  return { warnings: await warnings(d1, seasonId) };
}

export async function removeFixture(d1: D1Database, seasonId: string, id: string): Promise<EditResult> {
  const error = await editable(d1, seasonId);
  if (error) return { error };
  const [row] = await drizzle(d1)
    .delete(championnatFixtures)
    .where(and(eq(championnatFixtures.id, id), eq(championnatFixtures.seasonId, seasonId)))
    .returning({ id: championnatFixtures.id });
  if (!row) return { error: "championnatFixture" };
  return { warnings: await warnings(d1, seasonId) };
}

export type NewFixture = { date: string; fieldId: string; startTime: string; teamA: string; teamB: string };

export async function addFixture(d1: D1Database, seasonId: string, input: NewFixture): Promise<EditResult> {
  const error = await editable(d1, seasonId);
  if (error) return { error };
  const ids = await fiveTeamIds(d1, seasonId);
  const db = drizzle(d1);
  const [cancelled] = await db
    .select({ date: championnatCancelledDays.date })
    .from(championnatCancelledDays)
    .where(and(eq(championnatCancelledDays.seasonId, seasonId), eq(championnatCancelledDays.date, input.date)));
  const dayGames = (await loadGames(d1, seasonId)).filter((g) => g.date === input.date);
  const busy = dayGames.some((g) => [g.teamA, g.teamB].some((t) => t === input.teamA || t === input.teamB));
  if (
    !isWednesday(input.date) ||
    cancelled ||
    !isTime(input.startTime) ||
    !(await usable(d1, input.fieldId)) ||
    input.teamA === input.teamB ||
    !ids.includes(input.teamA) ||
    !ids.includes(input.teamB) ||
    busy
  ) {
    return { error: "championnatFixture" };
  }
  await db.insert(championnatFixtures).values({ id: crypto.randomUUID(), seasonId, date: input.date, fieldId: input.fieldId, startTime: input.startTime, teamAId: input.teamA, teamBId: input.teamB });
  return { warnings: await warnings(d1, seasonId) };
}

// The Fixtures of the Wednesday go; nothing is replayed and nothing is rebalanced.
export async function cancelDay(d1: D1Database, seasonId: string, date: string, reason = ""): Promise<EditResult> {
  const error = await editable(d1, seasonId);
  if (error) return { error };
  if (!isWednesday(date)) return { error: "championnatFixture" };
  const db = drizzle(d1);
  await db.batch([
    db.delete(championnatFixtures).where(and(eq(championnatFixtures.seasonId, seasonId), eq(championnatFixtures.date, date))),
    db.insert(championnatCancelledDays).values({ seasonId, date, reason: reason.trim() || null }).onConflictDoNothing(),
  ]);
  return { warnings: await warnings(d1, seasonId) };
}

export async function cancelledReasons(d1: D1Database, seasonId: string): Promise<Record<string, string>> {
  const rows = await drizzle(d1).select({ date: championnatCancelledDays.date, reason: championnatCancelledDays.reason }).from(championnatCancelledDays).where(eq(championnatCancelledDays.seasonId, seasonId));
  return Object.fromEntries(rows.flatMap((r) => (r.reason ? [[r.date, r.reason]] : [])));
}

export async function cancelledDays(d1: D1Database, seasonId: string): Promise<string[]> {
  const rows = await drizzle(d1).select({ date: championnatCancelledDays.date }).from(championnatCancelledDays).where(eq(championnatCancelledDays.seasonId, seasonId)).orderBy(asc(championnatCancelledDays.date));
  return rows.map((r) => r.date);
}

// What Adherents see: the published Fixtures of the current Season, grouped by Wednesday. A draft is never shown, not even to Admins.
export async function getPublishedChampionnat(d1: D1Database, view: View | null, personId: string | null = null) {
  const db = drizzle(d1);
  const empty = {
    fixtures: [] as Fixture[],
    cancelled: [] as string[],
    days: [] as DayView[],
    teamNames: {} as Record<string, string>,
    fieldNames: {} as Record<string, string>,
    kits: {} as Record<string, string[] | null>,
    ownTeamIds: [] as string[],
  };
  const [season] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.isCurrent, true));
  if (!season || (view !== "admin" && view !== "adherent") || (await isDraft(d1, season.id))) return empty;
  const fixtures = await loadGames(d1, season.id);
  const cancelled = await cancelledDays(d1, season.id);
  const teamRows = await db.select({ id: teams.id, name: teams.name, format: teams.format, kitHome: teams.kitHome, captainId: teams.captainId }).from(teams).where(eq(teams.seasonId, season.id));
  const fieldRows = await db.select({ id: fields.id, name: fields.name }).from(fields);
  const five = teamRows.filter((t) => t.format === "five").sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const played = personId ? new Set((await db.select({ teamId: teamPlayers.teamId }).from(teamPlayers).where(eq(teamPlayers.personId, personId))).map((r) => r.teamId)) : new Set<string>();
  return {
    fixtures,
    cancelled,
    days: buildDays(fixtures, cancelled, five.map((t) => t.id)),
    teamNames: Object.fromEntries(teamRows.map((t) => [t.id, t.name])),
    fieldNames: Object.fromEntries(fieldRows.map((f) => [f.id, f.name])),
    kits: Object.fromEntries(five.map((t) => [t.id, t.kitHome])),
    ownTeamIds: five.filter((t) => played.has(t.id) || (personId !== null && t.captainId === personId)).map((t) => t.id),
  };
}

// The Fixtures and Byes of one 5-a-side Team, once published.
export async function getTeamChampionnat(d1: D1Database, view: View | null, teamId: string) {
  const db = drizzle(d1);
  const [team] = await db.select({ seasonId: teams.seasonId, format: teams.format }).from(teams).where(eq(teams.id, teamId));
  if (!team || team.format !== "five") return null;
  const all = await visibleFixtures(d1, view, team.seasonId);
  if (!all.length) return null;
  const names = new Map((await db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.seasonId, team.seasonId))).map((t) => [t.id, t.name]));
  const fieldNames = new Map((await db.select({ id: fields.id, name: fields.name }).from(fields)).map((f) => [f.id, f.name]));
  return {
    fixtures: all
      .filter((g) => g.teamA === teamId || g.teamB === teamId)
      .map((g) => ({ id: g.id, date: g.date, startTime: g.startTime, fieldName: fieldNames.get(g.fieldId) ?? "", opponent: names.get(g.teamA === teamId ? g.teamB : g.teamA) ?? "" })),
    byes: byeDates(teamId, all),
  };
}

// Created on first use; there is no way to change it afterwards.
export async function calendarToken(d1: D1Database): Promise<string> {
  const db = drizzle(d1);
  await db.insert(championnatCalendar).values({ id: "main", token: crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "") }).onConflictDoNothing();
  const [row] = await db.select({ token: championnatCalendar.token }).from(championnatCalendar).where(eq(championnatCalendar.id, "main"));
  return row.token;
}

// null when the token is not the link: the feed lists the published Fixtures of every Season.
export async function championnatFeed(d1: D1Database, token: string): Promise<string | null> {
  if (token !== (await calendarToken(d1))) return null;
  const db = drizzle(d1);
  const rows = await db
    .select({ id: championnatFixtures.id, seasonId: championnatFixtures.seasonId, date: championnatFixtures.date, startTime: championnatFixtures.startTime, fieldId: championnatFixtures.fieldId, a: championnatFixtures.teamAId, b: championnatFixtures.teamBId })
    .from(championnatFixtures)
    .innerJoin(championnatPlans, eq(championnatPlans.seasonId, championnatFixtures.seasonId))
    .where(isNotNull(championnatPlans.publishedAt))
    .orderBy(asc(championnatFixtures.date), asc(championnatFixtures.startTime));
  const names = new Map((await db.select({ id: teams.id, name: teams.name }).from(teams)).map((t) => [t.id, t.name]));
  const fieldRows = new Map((await db.select({ id: fields.id, name: fields.name, address: fields.address }).from(fields)).map((f) => [f.id, f]));
  const events: CalendarEvent[] = rows.map((r) => ({
    uid: `championnat-${r.id}`,
    name: `${names.get(r.a) ?? ""} - ${names.get(r.b) ?? ""}`,
    date: r.date,
    startTime: r.startTime,
    fieldName: fieldRows.get(r.fieldId)?.name ?? null,
    address: fieldRows.get(r.fieldId)?.address ?? null,
    url: null,
  }));
  return buildCalendar(events);
}

export async function getAdminPlan(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const inputs = await loadInputs(d1, seasonId);
  const games = await loadGames(d1, seasonId);
  const fieldRows = await db.select({ id: fields.id, name: fields.name, isUsed: fields.isUsed, fiveASide: fields.fiveASide }).from(fields).orderBy(asc(fields.name));
  const counts = teamCounts(inputs.fiveTeams.map((t) => t.id), games);
  return {
    seasonId,
    ...inputs,
    fields: fieldRows.filter((f) => f.isUsed && f.fiveASide),
    fieldNames: Object.fromEntries(fieldRows.map((f) => [f.id, f.name])),
    games,
    warnings: imbalances(inputs.fiveTeams.map((t) => t.id), games),
    cancelled: await cancelledDays(d1, seasonId),
    reasons: await cancelledReasons(d1, seasonId),
    kits: Object.fromEntries(inputs.fiveTeams.map((t) => [t.id, t.kit])),
    counts: inputs.fiveTeams.map((t) => ({ team: t, ...counts.get(t.id)! })),
    seasons: await db.select({ id: seasons.id, name: seasons.name }).from(seasons).orderBy(desc(seasons.startDate)),
  };
}
