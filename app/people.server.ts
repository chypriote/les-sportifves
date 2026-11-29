import { and, asc, eq, ne, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, people, seasons, sessionLeads } from "./db/schema";
import { GENDERS, type Gender } from "./people";


export type PersonInput = {
  firstName: string;
  surname: string;
  email: string | null;
  phone: string | null;
  gender: Gender | null;
  birthDate: string | null;
  payerEmails: string[];
};

export type PersonError = "firstName" | "surname" | "email" | "gender" | "birthDate" | "payerEmails" | "emailTaken";
export type MembershipError = "season" | "membershipExists" | "endDate";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const orNull = (value: string) => value || null;
const isDate = (value: string) => DATE.test(value) && !Number.isNaN(Date.parse(value));

export function parsePersonForm(form: FormData): { value: PersonInput; error?: undefined } | { error: PersonError; value?: undefined } {
  const firstName = text(form, "firstName");
  const surname = text(form, "surname");
  const email = text(form, "email").toLowerCase();
  const gender = text(form, "gender");
  const birthDate = text(form, "birthDate");
  const payerEmails = [
    ...new Set(
      text(form, "payerEmails")
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    ),
  ];
  if (!firstName) return { error: "firstName" };
  if (!surname) return { error: "surname" };
  if (email && !EMAIL.test(email)) return { error: "email" };
  if (gender && !(GENDERS as readonly string[]).includes(gender)) return { error: "gender" };
  if (birthDate && !isDate(birthDate)) return { error: "birthDate" };
  if (!payerEmails.every((e) => EMAIL.test(e))) return { error: "payerEmails" };
  return {
    value: {
      firstName,
      surname,
      email: orNull(email),
      phone: orNull(text(form, "phone")),
      gender: (orNull(gender) as Gender | null),
      birthDate: orNull(birthDate),
      payerEmails,
    },
  };
}

async function emailTaken(d1: D1Database, email: string | null, exceptId?: string) {
  if (!email) return false;
  const same = sql`lower(${people.email}) = ${email.toLowerCase()}`;
  const rows = await drizzle(d1)
    .select({ id: people.id })
    .from(people)
    .where(exceptId ? and(same, ne(people.id, exceptId)) : same);
  return rows.length > 0;
}

export async function createPerson(d1: D1Database, input: PersonInput): Promise<{ id: string } | { error: "emailTaken" }> {
  if (await emailTaken(d1, input.email)) return { error: "emailTaken" };
  const id = crypto.randomUUID();
  await drizzle(d1).insert(people).values({ id, ...input });
  return { id };
}

export async function updatePerson(d1: D1Database, id: string, input: PersonInput): Promise<{ error?: "emailTaken" }> {
  if (await emailTaken(d1, input.email, id)) return { error: "emailTaken" };
  await drizzle(d1).update(people).set(input).where(eq(people.id, id));
  return {};
}

export async function setAdmin(d1: D1Database, id: string, isAdmin: boolean) {
  await drizzle(d1).update(people).set({ isAdmin }).where(eq(people.id, id));
}

export async function addMembership(
  d1: D1Database,
  m: { personId: string; seasonId: string; teamPreference: string | null },
): Promise<{ error?: MembershipError }> {
  const db = drizzle(d1);
  const [season] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.id, m.seasonId));
  if (!season) return { error: "season" };
  const [existing] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.personId, m.personId), eq(memberships.seasonId, m.seasonId)));
  if (existing) return { error: "membershipExists" };
  await db.insert(memberships).values({ id: crypto.randomUUID(), ...m });
  return {};
}

export async function updateMembership(
  d1: D1Database,
  id: string,
  m: { teamPreference: string | null; endDate: string | null },
): Promise<{ error?: "endDate" }> {
  if (m.endDate && !isDate(m.endDate)) return { error: "endDate" };
  await drizzle(d1).update(memberships).set(m).where(eq(memberships.id, id));
  return {};
}

export async function listPeople(d1: D1Database) {
  return drizzle(d1).select().from(people).orderBy(asc(people.surname), asc(people.firstName));
}

export async function getPersonPage(d1: D1Database, id: string) {
  const db = drizzle(d1);
  const [person] = await db.select().from(people).where(eq(people.id, id));
  if (!person) return null;
  const rows = await db
    .select({
      id: memberships.id,
      seasonId: memberships.seasonId,
      seasonName: seasons.name,
      teamPreference: memberships.teamPreference,
      endDate: memberships.endDate,
    })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(eq(memberships.personId, id))
    .orderBy(asc(seasons.startDate));
  const leadSeasons = new Set(
    (await db.select({ seasonId: sessionLeads.seasonId }).from(sessionLeads).where(eq(sessionLeads.personId, id))).map((l) => l.seasonId),
  );
  const allSeasons = await db.select({ id: seasons.id, name: seasons.name }).from(seasons).orderBy(asc(seasons.startDate));
  return { person, memberships: rows.map((m) => ({ ...m, isSessionLead: leadSeasons.has(m.seasonId) })), seasons: allSeasons };
}

export function membershipFields(form: FormData) {
  return { teamPreference: orNull(text(form, "teamPreference")), endDate: orNull(text(form, "endDate")) };
}

export function formText(form: FormData, name: string) {
  return text(form, name);
}
