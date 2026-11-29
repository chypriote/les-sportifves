import { and, asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import {
  championnatFixtures,
  championnatPlans,
  championnatSlotChanges,
  championnatSlots,
  fields,
  seasons,
  teams,
} from "./db/schema";
import { generate, isWednesday, slotsOn, teamCounts, wednesdaysBetween, type Game } from "./championnat";
import type { View } from "./views.server";

export type ChampionnatError =
  | "championnatDates"
  | "championnatTeams"
  | "championnatTooManySlots"
  | "championnatPublished"
  | "championnatSlot"
  | "championnatChange";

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
    .select({ id: teams.id, name: teams.name })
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

async function loadGames(d1: D1Database, seasonId: string): Promise<Game[]> {
  const rows = await drizzle(d1)
    .select()
    .from(championnatFixtures)
    .where(eq(championnatFixtures.seasonId, seasonId))
    .orderBy(asc(championnatFixtures.date), asc(championnatFixtures.startTime), asc(championnatFixtures.fieldId));
  return rows.map((r) => ({ date: r.date, fieldId: r.fieldId, startTime: r.startTime, teamA: r.teamAId, teamB: r.teamBId }));
}

// The draft is for Admins only; everybody else gets the Fixtures once they are published.
export async function visibleFixtures(d1: D1Database, view: View | null, seasonId: string): Promise<Game[]> {
  if (view === "admin" || (view === "adherent" && !(await isDraft(d1, seasonId)))) return loadGames(d1, seasonId);
  return [];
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
    counts: inputs.fiveTeams.map((t) => ({ team: t, ...counts.get(t.id)! })),
    seasons: await db.select({ id: seasons.id, name: seasons.name }).from(seasons).orderBy(desc(seasons.startDate)),
  };
}
