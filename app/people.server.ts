import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { licences, memberships, people, seasons, sessionLeads, teams } from "./db/schema";
import { formText, orNull } from "./form";
import { PLAYER_LEVELS, REGULARITIES, type PlayerLevel, type Regularity } from "./memberships";
import { activeMembership } from "./memberships.server";
import { isValidLicence } from "./licences";
import { GENDERS, type Gender } from "./people";
import { teamNamesByPerson } from "./teams.server";
import { isCurrentSeason, isDate, seasonExists } from "./seasons.server";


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
export type MembershipError = "season" | "membershipExists" | "endDate" | "playerLevel" | "regularity";
type MembershipAnswers = { playerLevel?: PlayerLevel | null; regularity?: Regularity | null };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;


export function parsePersonForm(form: FormData): { value: PersonInput; error?: undefined } | { error: PersonError; value?: undefined } {
  const firstName = formText(form, "firstName");
  const surname = formText(form, "surname");
  const email = formText(form, "email").toLowerCase();
  const gender = formText(form, "gender");
  const birthDate = formText(form, "birthDate");
  const payerEmails = [
    ...new Set(
      formText(form, "payerEmails")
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
      phone: orNull(formText(form, "phone")),
      gender: (orNull(gender) as Gender | null),
      birthDate: orNull(birthDate),
      payerEmails,
    },
  };
}

async function emailOwner(d1: D1Database, email: string | null, exceptId?: string) {
  if (!email) return null;
  const same = sql`lower(${people.email}) = ${email.toLowerCase()}`;
  const [owner] = await drizzle(d1)
    .select({ id: people.id, firstName: people.firstName, surname: people.surname })
    .from(people)
    .where(exceptId ? and(same, ne(people.id, exceptId)) : same);
  return owner ?? null;
}

const emailTaken = async (d1: D1Database, email: string | null, exceptId?: string) => (await emailOwner(d1, email, exceptId)) !== null;

export async function createPerson(
  d1: D1Database,
  input: PersonInput,
): Promise<{ id: string } | { error: "emailTaken"; owner: { id: string; name: string } }> {
  const owner = await emailOwner(d1, input.email);
  if (owner) return { error: "emailTaken", owner: { id: owner.id, name: `${owner.firstName} ${owner.surname}` } };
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
  m: { personId: string; seasonId: string; teamPreference: string | null; fiveASide?: boolean; sevenASide?: boolean } & MembershipAnswers,
): Promise<{ error?: MembershipError }> {
  const db = drizzle(d1);
  if (!(await seasonExists(d1, m.seasonId))) return { error: "season" };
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
  m: { teamPreference: string | null; endDate: string | null; fiveASide?: boolean; sevenASide?: boolean } & MembershipAnswers,
): Promise<{ error?: "endDate" }> {
  if (m.endDate && !isDate(m.endDate)) return { error: "endDate" };
  await drizzle(d1).update(memberships).set(m).where(eq(memberships.id, id));
  return {};
}

export async function listPeople(d1: D1Database) {
  return drizzle(d1).select().from(people).orderBy(asc(people.surname), asc(people.firstName));
}

export type AdminPerson = {
  id: string;
  firstName: string;
  surname: string;
  email: string | null;
  isAdmin: boolean;
  isCaptain: boolean;
  isFormer: boolean;
  teamNames: string[];
  missingLicence: boolean;
};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// All people sorted by surname. A Former (Ancien.ne) has no active Membership in the current Season and is not an Admin; Formers are left out unless asked for.
// `adherent` keeps people with ("yes") or without ("no") an active Membership in the current Season; "no" also shows the Anciens.
// `query` matches name or e-mail; `team` is a Team name of the current Season.
export async function listAdminPeople(
  d1: D1Database,
  today: string,
  filter: { query: string; team: string; former: boolean; adherent?: "yes" | "no" | "" },
): Promise<AdminPerson[]> {
  const db = drizzle(d1);
  const all = await listPeople(d1);
  const active = new Set(
    (
      await db
        .select({ personId: memberships.personId })
        .from(memberships)
        .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
        .where(and(isCurrentSeason, activeMembership(today)))
    ).map((m) => m.personId),
  );
  const captains = new Set(
    (
      await db
        .select({ captainId: teams.captainId, captain2Id: teams.captain2Id })
        .from(teams)
        .innerJoin(seasons, eq(seasons.id, teams.seasonId))
        .where(isCurrentSeason)
    ).flatMap((t) => [t.captainId, t.captain2Id]),
  );
  const withLicence = new Set(
    (await db.select().from(licences))
      .filter((l) => l.personId && isValidLicence(l, today))
      .map((l) => l.personId),
  );
  const teamNames = await teamNamesByPerson(d1, today);
  const query = plain(filter.query.trim());
  return all
    .map((p) => ({
      id: p.id,
      firstName: p.firstName,
      surname: p.surname,
      email: p.email,
      isAdmin: p.isAdmin,
      isCaptain: captains.has(p.id),
      isFormer: !active.has(p.id) && !p.isAdmin,
      teamNames: teamNames.get(p.id) ?? [],
      missingLicence: active.has(p.id) && !withLicence.has(p.id),
    }))
    .filter((p) => filter.former || filter.adherent === "no" || !p.isFormer)
    .filter((p) => !filter.adherent || active.has(p.id) === (filter.adherent === "yes"))
    .filter((p) => !filter.team || p.teamNames.includes(filter.team))
    .filter((p) => !query || plain(`${p.firstName} ${p.surname} ${p.surname} ${p.firstName} ${p.email ?? ""}`).includes(query));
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
      isCurrent: seasons.isCurrent,
      teamPreference: memberships.teamPreference,
      endDate: memberships.endDate,
      fiveASide: memberships.fiveASide,
      sevenASide: memberships.sevenASide,
      playerLevel: memberships.playerLevel,
      regularity: memberships.regularity,
    })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(eq(memberships.personId, id))
    .orderBy(asc(seasons.startDate));
  const leadSeasons = new Set(
    (await db.select({ seasonId: sessionLeads.seasonId }).from(sessionLeads).where(eq(sessionLeads.personId, id))).map((l) => l.seasonId),
  );
  const allSeasons = await db.select({ id: seasons.id, name: seasons.name, isCurrent: seasons.isCurrent }).from(seasons).orderBy(asc(seasons.startDate));
  return { person, memberships: rows.map((m) => ({ ...m, isSessionLead: leadSeasons.has(m.seasonId) })), seasons: allSeasons };
}

// What the header card shows: current Teams, and the Captain and Former marks. A Former has no active Membership in the current Season and is not an Admin.
export async function getPersonStatus(d1: D1Database, person: { id: string; isAdmin: boolean }, today: string) {
  const db = drizzle(d1);
  const [captained] = await db
    .select({ id: teams.id })
    .from(teams)
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(isCurrentSeason, or(eq(teams.captainId, person.id), eq(teams.captain2Id, person.id))));
  const [member] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(and(eq(memberships.personId, person.id), isCurrentSeason, activeMembership(today)));
  return {
    teams: (await teamNamesByPerson(d1, today)).get(person.id) ?? [],
    isCaptain: !!captained,
    isFormer: !person.isAdmin && !member,
  };
}

export function membershipFields(form: FormData) {
  const formats = form.getAll("formats");
  return {
    teamPreference: orNull(formText(form, "teamPreference")),
    endDate: orNull(formText(form, "endDate")),
    fiveASide: formats.includes("five"),
    sevenASide: formats.includes("seven"),
  };
}

// The Player Level and Régularité selects of the Membership form; an empty choice is "no answer".
export function membershipAnswers(
  form: FormData,
): { value: Required<MembershipAnswers>; error?: undefined } | { error: "playerLevel" | "regularity"; value?: undefined } {
  const level = formText(form, "playerLevel");
  const regularity = formText(form, "regularity");
  const playerLevel = PLAYER_LEVELS.find((l) => String(l) === level);
  if (level && !playerLevel) return { error: "playerLevel" };
  const known = REGULARITIES.find((r) => r === regularity);
  if (regularity && !known) return { error: "regularity" };
  return { value: { playerLevel: playerLevel ?? null, regularity: known ?? null } };
}
