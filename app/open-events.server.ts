import { and, asc, eq, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { buildCalendar, isTime, type CalendarEvent } from "./calendar";
import { fields, openEventLinks, openEvents, seasons, sundayTournaments } from "./db/schema";
import { ensureTournaments } from "./tournaments.server";

export type OpenEventError = "openEvent" | "name" | "date" | "time" | "address" | "link";
export type OpenEventLink = { label: string; url: string };
export type OpenEventInput = {
  name: string;
  date: string;
  startTime: string;
  address: string;
  description: string;
  links: OpenEventLink[];
};
export type OpenEventView = {
  id: string;
  name: string;
  date: string;
  startTime: string;
  address: string;
  description: string | null;
  links: OpenEventLink[];
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Nearest first, each with its links in the Admin's order.
export async function listOpenEvents(d1: D1Database): Promise<OpenEventView[]> {
  const db = drizzle(d1);
  const events = await db.select().from(openEvents).orderBy(asc(openEvents.date), asc(openEvents.startTime));
  const links = await db.select().from(openEventLinks).orderBy(asc(openEventLinks.position));
  return events.map((e) => ({
    ...e,
    links: links.filter((l) => l.openEventId === e.id).map(({ label, url }) => ({ label, url })),
  }));
}

// The next event is the first one that is not past: today counts as not past. The rest of those are upcoming.
export function splitOpenEvents<E extends { date: string }>(events: E[], today: string): { next: E | null; upcoming: E[]; past: E[] } {
  const coming = events.filter((e) => e.date >= today);
  return {
    next: coming[0] ?? null,
    upcoming: coming.slice(1),
    past: events.filter((e) => e.date < today).reverse(),
  };
}

// id null creates one. A link row left empty is dropped.
export async function saveOpenEvent(d1: D1Database, id: string | null, input: OpenEventInput): Promise<{ id: string } | { error: OpenEventError }> {
  const name = input.name.trim();
  const address = input.address.trim();
  const links = input.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.label || l.url);
  if (!name) return { error: "name" };
  if (!DATE.test(input.date) || Number.isNaN(Date.parse(input.date))) return { error: "date" };
  if (!isTime(input.startTime)) return { error: "time" };
  if (!address) return { error: "address" };
  if (links.some((l) => !l.label || !/^https?:\/\/\S+$/.test(l.url))) return { error: "link" };
  const db = drizzle(d1);
  const values = {
    name,
    date: input.date,
    startTime: input.startTime,
    address,
    description: input.description.trim() || null,
  };
  if (id === null) {
    id = crypto.randomUUID();
    await db.insert(openEvents).values({ id, ...values });
  } else {
    const [row] = await db.update(openEvents).set(values).where(eq(openEvents.id, id)).returning({ id: openEvents.id });
    if (!row) return { error: "openEvent" };
  }
  const eventId = id;
  await db.delete(openEventLinks).where(eq(openEventLinks.openEventId, eventId));
  if (links.length)
    await db.insert(openEventLinks).values(
      links.map((l, position) => ({
        id: crypto.randomUUID(),
        openEventId: eventId,
        ...l,
        position,
      })),
    );
  return { id };
}

export async function deleteOpenEvent(d1: D1Database, id: string): Promise<{ error?: OpenEventError }> {
  const db = drizzle(d1);
  const [row] = await db.select({ id: openEvents.id }).from(openEvents).where(eq(openEvents.id, id));
  if (!row) return { error: "openEvent" };
  await db.batch([db.delete(openEventLinks).where(eq(openEventLinks.openEventId, id)), db.delete(openEvents).where(eq(openEvents.id, id))]);
  return {};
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
      fieldName: null,
      address: null,
      url: null,
      description: [e.description, ...e.links.map((l) => `${l.label} : ${l.url}`)].filter(Boolean).join("\n"),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

export async function calendarFeed(d1: D1Database, helloAssoOrganization?: string): Promise<string> {
  return buildCalendar(await calendarEvents(d1, helloAssoOrganization));
}
