import { and, asc, count, desc, eq, inArray, isNull, lt, max, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, payments, people, seasonPrices, seasons, teamPlayers, teams } from "./db/schema";
import { formSlugFromLink } from "./tournaments";

export type SeasonError = "seasonDates" | "seasonExists" | "draftExists" | "noCurrentSeason" | "noDraft" | "formLink" | "season";

// The one clock: the day in Paris, as YYYY-MM-DD.
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);

// A real day written YYYY-MM-DD.
export function isDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(text);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

// The condition of a query on the current Season.
export const isCurrentSeason = eq(seasons.isCurrent, true);

export async function getCurrentSeason(d1: D1Database) {
  const [season] = await drizzle(d1).select().from(seasons).where(isCurrentSeason);
  return season ?? null;
}

export async function currentSeasonId(d1: D1Database): Promise<string | null> {
  return (await getCurrentSeason(d1))?.id ?? null;
}

export async function seasonExists(d1: D1Database, id: string) {
  const [season] = await drizzle(d1).select({ id: seasons.id }).from(seasons).where(eq(seasons.id, id));
  return Boolean(season);
}

// The Season a page shows: the requested one when it exists, else the one that starts last
// (the Draft Season while there is one).
export async function resolveSeasonId(d1: D1Database, requested: string | null): Promise<string | null> {
  if (requested && (await seasonExists(d1, requested))) return requested;
  const [latest] = await drizzle(d1).select({ id: seasons.id }).from(seasons).orderBy(desc(seasons.startDate)).limit(1);
  return latest?.id ?? null;
}

// Named by its years, like 2026-27.
function seasonName(startDate: string, endDate: string) {
  const start = Number(startDate.slice(0, 4));
  const end = Number(endDate.slice(0, 4));
  return end === start ? String(start) : `${start}-${String(end % 100).padStart(2, "0")}`;
}

export async function getDraftSeason(d1: D1Database) {
  const [draft] = await drizzle(d1).select().from(seasons).where(eq(seasons.isDraft, true));
  return draft ?? null;
}

// Past Seasons, latest first: neither the current Season nor the Draft Season.
export async function listPastSeasons(d1: D1Database) {
  const all = await drizzle(d1).select().from(seasons).orderBy(desc(seasons.startDate));
  return all.filter((s) => !s.isCurrent && !s.isDraft);
}

// Copies the Team names (and Formats) of the current Season. Fields belong to no Season, so they carry over as they are.
export async function createDraftSeason(
  d1: D1Database,
  input: { startDate: string; endDate: string },
): Promise<{ id: string } | { error: SeasonError }> {
  const db = drizzle(d1);
  if (!isDate(input.startDate) || !isDate(input.endDate) || input.endDate <= input.startDate) return { error: "seasonDates" };
  if (await getDraftSeason(d1)) return { error: "draftExists" };
  const current = await getCurrentSeason(d1);
  if (!current) return { error: "noCurrentSeason" };
  const name = seasonName(input.startDate, input.endDate);
  if (await seasonExists(d1, name)) return { error: "seasonExists" };
  const copied = await db.select().from(teams).where(eq(teams.seasonId, current.id));
  await db.batch([
    db.insert(seasons).values({ id: name, name, startDate: input.startDate, endDate: input.endDate, isDraft: true }),
    ...copied.map((t) => db.insert(teams).values({ id: crypto.randomUUID(), seasonId: name, name: t.name, format: t.format })),
  ]);
  return { id: name };
}

// The Season before this one, by start date.
export async function previousSeasonId(d1: D1Database, seasonId: string): Promise<string | null> {
  const db = drizzle(d1);
  const [season] = await db.select({ startDate: seasons.startDate }).from(seasons).where(eq(seasons.id, seasonId));
  if (!season) return null;
  const [previous] = await db
    .select({ id: seasons.id })
    .from(seasons)
    .where(lt(seasons.startDate, season.startDate))
    .orderBy(desc(seasons.startDate))
    .limit(1);
  return previous?.id ?? null;
}

// Everyone with a Membership in the Season, with their Teams and Captain role of the previous Season.
export async function draftPool(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const members = await db
    .select({
      personId: people.id,
      firstName: people.firstName,
      surname: people.surname,
      teamPreference: memberships.teamPreference,
      gender: people.gender,
      playerLevel: memberships.playerLevel,
      regularity: memberships.regularity,
      fiveASide: memberships.fiveASide,
      sevenASide: memberships.sevenASide,
    })
    .from(memberships)
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(eq(memberships.seasonId, seasonId))
    .orderBy(asc(people.surname), asc(people.firstName));
  const previousId = await previousSeasonId(d1, seasonId);
  const previousTeams = new Map<string, Set<string>>();
  const previousByFormat = new Map<string, Set<string>>();
  const captains = new Set<string>();
  if (previousId) {
    const list = await db.select().from(teams).where(eq(teams.seasonId, previousId)).orderBy(asc(teams.name));
    const links = list.length
      ? await db.select().from(teamPlayers).where(inArray(teamPlayers.teamId, list.map((t) => t.id)))
      : [];
    for (const t of list) {
      for (const id of [t.captainId, t.captain2Id]) {
        if (!id) continue;
        captains.add(id);
        previousTeams.set(id, (previousTeams.get(id) ?? new Set()).add(t.name));
        previousByFormat.set(`${t.format}:${id}`, (previousByFormat.get(`${t.format}:${id}`) ?? new Set()).add(t.name));
      }
    }
    for (const l of links) {
      const t = list.find((x) => x.id === l.teamId)!;
      previousTeams.set(l.personId, (previousTeams.get(l.personId) ?? new Set()).add(t.name));
      previousByFormat.set(`${t.format}:${l.personId}`, (previousByFormat.get(`${t.format}:${l.personId}`) ?? new Set()).add(t.name));
    }
  }
  return members.map((m) => ({
    ...m,
    previousTeams: [...(previousTeams.get(m.personId) ?? [])].sort(),
    previousFive: [...(previousByFormat.get(`five:${m.personId}`) ?? [])].sort(),
    previousSeven: [...(previousByFormat.get(`seven:${m.personId}`) ?? [])].sort(),
    captainLastSeason: captains.has(m.personId),
  }));
}

// The Teams of a Season with the ids of their players (Captains count as players).
export async function seasonTeams(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const list = await db.select().from(teams).where(eq(teams.seasonId, seasonId)).orderBy(asc(teams.name));
  const links = list.length ? await db.select().from(teamPlayers).where(inArray(teamPlayers.teamId, list.map((t) => t.id))) : [];
  return list.map((t) => {
    const captains = [t.captainId, t.captain2Id].filter((id): id is string => id !== null);
    const playerIds = [...new Set([...links.filter((l) => l.teamId === t.id).map((l) => l.personId), ...captains])];
    return { id: t.id, name: t.name, format: t.format, kitHome: t.kitHome, captainIds: captains, playerIds };
  });
}

export async function publishDraft(d1: D1Database): Promise<{ id: string } | { error: SeasonError }> {
  const db = drizzle(d1);
  const draft = await getDraftSeason(d1);
  if (!draft) return { error: "noDraft" };
  // One statement order: the unique index allows one current Season at a time.
  await db.batch([
    db.update(seasons).set({ isCurrent: false }).where(isCurrentSeason),
    db.update(seasons).set({ isCurrent: true, isDraft: false }).where(eq(seasons.id, draft.id)),
  ]);
  return { id: draft.id };
}

// Every Season, latest first, with what the Seasons page shows: Adherents, the Membership Fee Payments
// (the last one's date, how many have no person yet) and the prices of the form with their Formats.
export async function listSeasonOverviews(d1: D1Database) {
  const db = drizzle(d1);
  const all = await db.select().from(seasons).orderBy(desc(seasons.startDate));
  const adherents = await db.select({ seasonId: memberships.seasonId, n: count() }).from(memberships).groupBy(memberships.seasonId);
  const fees = await db
    .select({
      seasonId: payments.seasonId,
      n: count(),
      toLink: sql<number>`coalesce(sum(case when ${payments.personId} is null then 1 else 0 end), 0)`,
      last: max(payments.paidAt),
    })
    .from(payments)
    .where(and(isNull(payments.tournamentId), isNull(payments.manualType)))
    .groupBy(payments.seasonId);
  const prices = await db.select().from(seasonPrices).orderBy(asc(seasonPrices.name));
  return all.map((s) => {
    const fee = fees.find((f) => f.seasonId === s.id);
    return {
      id: s.id,
      name: s.name,
      startDate: s.startDate,
      endDate: s.endDate,
      isCurrent: s.isCurrent,
      isDraft: s.isDraft,
      formSlug: s.helloassoFormSlug,
      adherents: adherents.find((a) => a.seasonId === s.id)?.n ?? 0,
      payments: fee?.n ?? 0,
      toLink: fee?.toLink ?? 0,
      lastPaymentDate: fee?.last ?? null,
      prices: prices.filter((p) => p.seasonId === s.id).map(({ name, fiveASide, sevenASide }) => ({ name, fiveASide, sevenASide })),
    };
  });
}

// Dates and HelloAsso membership form of a Season. An empty link removes the form.
export async function updateSeason(
  d1: D1Database,
  id: string,
  input: { startDate: string; endDate: string; formLink: string },
): Promise<{ error?: SeasonError }> {
  if (!isDate(input.startDate) || !isDate(input.endDate) || input.endDate <= input.startDate) return { error: "seasonDates" };
  const slug = input.formLink ? formSlugFromLink(input.formLink) : null;
  if (input.formLink && !slug) return { error: "formLink" };
  const db = drizzle(d1);
  if (!(await seasonExists(d1, id))) return { error: "season" };
  await db.update(seasons).set({ startDate: input.startDate, endDate: input.endDate, helloassoFormSlug: slug }).where(eq(seasons.id, id));
  return {};
}
