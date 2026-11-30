import { and, asc, eq, gte, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getOwnRecord } from "./adherents.server";
import { listOwnChangeRequests } from "./change-requests.server";
import { medicalCertificates, payments, seasons, teamPlayers, teams } from "./db/schema";
import { listOwnLicences } from "./licences.server";
import { isValidLicence } from "./licences";
import { isCurrentSeason } from "./seasons.server";

// Everything /me shows, for one person. Each query is keyed on personId: no one else's data comes back.
export async function getMyRecord(d1: D1Database, personId: string, today: string) {
  const record = await getOwnRecord(d1, personId, today);
  if (!record) return null;
  const db = drizzle(d1);
  const current = isCurrentSeason;

  const own = await db
    .select({ id: teams.id, name: teams.name, format: teams.format, captainId: teams.captainId, kitHome: teams.kitHome, kitAway: teams.kitAway })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(seasons, eq(seasons.id, teams.seasonId))
    .where(and(current, eq(teamPlayers.personId, personId)))
    .orderBy(asc(teams.format), asc(teams.name));
  const myTeams = own.map(({ captainId, ...team }) => ({ ...team, isCaptain: captainId === personId }));

  const [fee] = await db
    .select({ cents: sql<number | null>`sum(${payments.amountCents})` })
    .from(payments)
    .innerJoin(seasons, eq(seasons.id, payments.seasonId))
    .where(and(current, eq(payments.personId, personId), isNull(payments.tournamentId), isNull(payments.manualType)));

  const [certificate] = await db
    .select({ id: medicalCertificates.id, validUntil: medicalCertificates.validUntil })
    .from(medicalCertificates)
    .innerJoin(seasons, eq(seasons.id, medicalCertificates.seasonId))
    .where(and(current, eq(medicalCertificates.personId, personId)));
  const [valid] = await db
    .select({ id: medicalCertificates.id })
    .from(medicalCertificates)
    .innerJoin(seasons, eq(seasons.id, medicalCertificates.seasonId))
    .where(and(current, eq(medicalCertificates.personId, personId), gte(medicalCertificates.validUntil, today)));

  const licences = await listOwnLicences(d1, personId);
  const licence = licences.find((l) => isValidLicence(l, today)) ?? licences.at(-1) ?? null;

  return {
    ...record,
    teams: myTeams,
    feeCents: fee?.cents ?? null,
    documents: {
      photo: record.person.photoKey ? ("present" as const) : ("missing" as const),
      certificate: certificate
        ? { id: certificate.id, validUntil: certificate.validUntil, status: valid ? ("valid" as const) : ("expired" as const) }
        : null,
      licence: licence ? { number: licence.number, status: isValidLicence(licence, today) ? ("valid" as const) : ("notValid" as const) } : null,
    },
    changeRequests: await listOwnChangeRequests(d1, personId),
  };
}
