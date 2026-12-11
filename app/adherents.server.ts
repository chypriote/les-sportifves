import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { phoneLast4, shortNames } from "./adherents";
import { memberships, people, seasons } from "./db/schema";
import { activeMembership } from "./memberships.server";
import { phonesVisibleTo, teamNamesByPerson } from "./teams.server";
import { isCurrentSeason } from "./seasons.server";

export function currentAdherents(d1: D1Database, today: string) {
  return drizzle(d1)
    .select({ person: people, teamPreference: memberships.teamPreference, playerLevel: memberships.playerLevel, regularity: memberships.regularity })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(and(isCurrentSeason, activeMembership(today)))
    .orderBy(asc(people.firstName), asc(people.surname));
}

// What an Adherent may see of the others. Nothing else is selected into the result.
// The full phone number goes out only for the people the viewer may see it of (see phonesVisibleTo).
export async function listShortForm(d1: D1Database, today: string, viewerId: string) {
  const rows = (await currentAdherents(d1, today)).map((r) => r.person);
  const names = shortNames(rows);
  const teamNames = await teamNamesByPerson(d1, today);
  const visible = await phonesVisibleTo(d1, viewerId);
  return rows.map((p) => ({
    id: p.id,
    name: names.get(p.id)!,
    phoneLast4: phoneLast4(p.phone),
    phone: visible.has(p.id) ? p.phone : null,
    teams: teamNames.get(p.id) ?? [],
  }));
}

function recordFields({ isAdmin, ...fields }: typeof people.$inferSelect) {
  void isAdmin;
  return fields;
}

export async function listFull(d1: D1Database, today: string) {
  const teamNames = await teamNamesByPerson(d1, today);
  return (await currentAdherents(d1, today)).map((r) => ({
    ...recordFields(r.person),
    teamPreference: r.teamPreference,
    teams: teamNames.get(r.person.id) ?? [],
  }));
}

export async function getOwnRecord(d1: D1Database, personId: string, today: string) {
  const db = drizzle(d1);
  const [person] = await db.select().from(people).where(eq(people.id, personId));
  if (!person) return null;
  const [current] = (await currentAdherents(d1, today)).filter((r) => r.person.id === personId);
  return {
    person: recordFields(person),
    teamPreference: current?.teamPreference ?? null,
    playerLevel: current?.playerLevel ?? null,
    regularity: current?.regularity ?? null,
  };
}
