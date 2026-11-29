import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sundayTeams, sundayTournaments, tournamentParticipations } from "./db/schema";

export type TeamError = "tournament" | "teamName" | "team" | "participation";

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
