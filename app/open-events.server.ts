import { and, asc, eq, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { buildCalendar, isTime, type CalendarEvent } from "./calendar";
import { fields, openEvents, seasons, sundayTournaments } from "./db/schema";
import { ensureTournaments } from "./tournaments.server";

export type OpenEventError = "openEvent" | "name" | "date" | "time" | "field" | "url";
export type OpenEventInput = { name: string; date: string; startTime: string; fieldId: string; registrationUrl: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function listOpenEvents(d1: D1Database) {
  return drizzle(d1)
    .select({
      id: openEvents.id,
      name: openEvents.name,
      date: openEvents.date,
      startTime: openEvents.startTime,
      fieldId: openEvents.fieldId,
      fieldName: fields.name,
      address: fields.address,
      registrationUrl: openEvents.registrationUrl,
    })
    .from(openEvents)
    .innerJoin(fields, eq(fields.id, openEvents.fieldId))
    .orderBy(asc(openEvents.date), asc(openEvents.startTime));
}

// id null creates one.
export async function saveOpenEvent(d1: D1Database, id: string | null, input: OpenEventInput): Promise<{ id: string } | { error: OpenEventError }> {
  const name = input.name.trim();
  const url = input.registrationUrl.trim();
  if (!name) return { error: "name" };
  if (!DATE.test(input.date) || Number.isNaN(Date.parse(input.date))) return { error: "date" };
  if (!isTime(input.startTime)) return { error: "time" };
  if (url && !/^https?:\/\/\S+$/.test(url)) return { error: "url" };
  const db = drizzle(d1);
  const [field] = await db.select({ id: fields.id }).from(fields).where(eq(fields.id, input.fieldId));
  if (!field) return { error: "field" };
  const values = { name, date: input.date, startTime: input.startTime, fieldId: input.fieldId, registrationUrl: url || null };
  if (id === null) {
    id = crypto.randomUUID();
    await db.insert(openEvents).values({ id, ...values });
  } else {
    const [row] = await db.update(openEvents).set(values).where(eq(openEvents.id, id)).returning({ id: openEvents.id });
    if (!row) return { error: "openEvent" };
  }
  return { id };
}

// Sunday Tournaments (not cancelled) and Open Events, with nothing about people or Teams.
export async function calendarEvents(d1: D1Database, helloAssoOrganization?: string): Promise<CalendarEvent[]> {
  const db = drizzle(d1);
  const [season] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.isCurrent, true));
  if (season) await ensureTournaments(d1, season.id);
  const tournaments = season
    ? await db
    .select({
      id: sundayTournaments.id,
      date: sundayTournaments.date,
      startTime: sundayTournaments.startTime,
      slug: sundayTournaments.registrationFormSlug,
      fieldName: fields.name,
      address: fields.address,
    })
    .from(sundayTournaments)
    .leftJoin(fields, eq(fields.id, sundayTournaments.fieldId))
    .where(and(eq(sundayTournaments.seasonId, season.id), ne(sundayTournaments.status, "cancelled")))
    .orderBy(asc(sundayTournaments.date))
    : [];
  const events = await listOpenEvents(d1);
  return [
    ...tournaments.map((t) => ({
      uid: `sunday-${t.id}`,
      name: "Tournoi du dimanche",
      date: t.date,
      startTime: t.startTime,
      fieldName: t.fieldName,
      address: t.address,
      url: t.slug && helloAssoOrganization ? `https://www.helloasso.com/associations/${helloAssoOrganization}/evenements/${t.slug}` : null,
    })),
    ...events.map((e) => ({
      uid: `open-${e.id}`,
      name: e.name,
      date: e.date,
      startTime: e.startTime,
      fieldName: e.fieldName,
      address: e.address,
      url: e.registrationUrl,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

export async function calendarFeed(d1: D1Database, helloAssoOrganization?: string): Promise<string> {
  return buildCalendar(await calendarEvents(d1, helloAssoOrganization));
}
