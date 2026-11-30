import { asc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sundayTeams, sundayTournaments, tournamentParticipations } from "./db/schema";

export type TeamError = "tournament" | "teamName" | "team" | "participation" | "teamCount";

export async function createTeam(d1: D1Database, tournamentId: string, name: string): Promise<{ id: string } | { error: TeamError }> {
  const db = drizzle(d1);
  const [tournament] = await db.select({ id: sundayTournaments.id }).from(sundayTournaments).where(eq(sundayTournaments.id, tournamentId));
  if (!tournament) return { error: "tournament" };
  if (!name.trim()) return { error: "teamName" };
  const id = crypto.randomUUID();
  await db.insert(sundayTeams).values({ id, tournamentId, name: name.trim() });
  return { id };
}

export async function deleteTeam(d1: D1Database, id: string): Promise<{ error?: TeamError }> {
  const [team] = await drizzle(d1).select({ id: sundayTeams.id }).from(sundayTeams).where(eq(sundayTeams.id, id));
  if (!team) return { error: "team" };
  await drizzle(d1).delete(sundayTeams).where(eq(sundayTeams.id, id));
  return {};
}

// Moving a participation replaces its team, so a person is never in two.
export async function assignToTeam(d1: D1Database, participationId: string, teamId: string | null): Promise<{ error?: TeamError }> {
  const db = drizzle(d1);
  const [participation] = await db
    .select({ tournamentId: tournamentParticipations.tournamentId })
    .from(tournamentParticipations)
    .where(eq(tournamentParticipations.id, participationId));
  if (!participation) return { error: "participation" };
  if (teamId) {
    const [team] = await db.select({ tournamentId: sundayTeams.tournamentId }).from(sundayTeams).where(eq(sundayTeams.id, teamId));
    if (!team || team.tournamentId !== participation.tournamentId) return { error: "team" };
  }
  await db.update(tournamentParticipations).set({ teamId }).where(eq(tournamentParticipations.id, participationId));
  return {};
}

export const TEAM_COUNTS = [4, 5] as const;
export type TeamCount = (typeof TEAM_COUNTS)[number];

// A Sunday Tournament has 4 or 5 Sunday Teams (4 by default). Going down sends the people of the removed Sunday Teams to "Sans équipe".
export async function setTeamCount(d1: D1Database, tournamentId: string, count: number): Promise<{ error?: TeamError }> {
  if (count !== 4 && count !== 5) return { error: "teamCount" };
  const db = drizzle(d1);
  const [tournament] = await db.select({ id: sundayTournaments.id }).from(sundayTournaments).where(eq(sundayTournaments.id, tournamentId));
  if (!tournament) return { error: "tournament" };
  const teams = await db.select({ id: sundayTeams.id }).from(sundayTeams).where(eq(sundayTeams.tournamentId, tournamentId)).orderBy(asc(sundayTeams.name));
  const removed = teams.slice(count).map((t) => t.id);
  if (removed.length) {
    await db.update(tournamentParticipations).set({ teamId: null }).where(inArray(tournamentParticipations.teamId, removed));
    await db.delete(sundayTeams).where(inArray(sundayTeams.id, removed));
  }
  for (let n = teams.length + 1; n <= count; n++) await db.insert(sundayTeams).values({ id: crypto.randomUUID(), tournamentId, name: `Équipe ${n}` });
  return {};
}
