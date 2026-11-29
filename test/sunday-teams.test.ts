import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { people, seasons, sundayTeams, sundayTournaments, tournamentParticipations } from "../app/db/schema";
import { loader as pageLoader } from "../app/routes/admin-tournament";
import { assignToTeam, createTeam, deleteTeam } from "../app/sunday-teams.server";
import { getTournamentPage, listParticipantNames, removeParticipation } from "../app/tournaments.server";

const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [tournamentParticipations, sundayTeams, sundayTournaments, people, seasons]) await db.delete(table);
  await db.insert(seasons).values({ id: "s", name: "s", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(sundayTournaments).values([
    { id: "t1", seasonId: "s", month: "2026-10", date: "2026-10-04" },
    { id: "t2", seasonId: "s", month: "2026-11", date: "2026-11-01" },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" },
    { id: "bob", firstName: "Bob", surname: "Martin", email: "bob@example.org" },
  ]);
  await db.insert(tournamentParticipations).values([
    { id: "p-ada", tournamentId: "t1", personId: "ada" },
    { id: "p-bob", tournamentId: "t1", personId: "bob" },
    { id: "p-ada2", tournamentId: "t2", personId: "ada" },
  ]);
});

const teamsOf = async () => (await getTournamentPage(env.DB, "t1"))!.participants.map((p) => [p.id, p.teamId]);

describe("Sunday Teams", () => {
  it("creates Sunday Teams for one Sunday Tournament and puts participations in them", async () => {
    const a = await createTeam(env.DB, "t1", "Rouge");
    const b = await createTeam(env.DB, "t1", "Bleu");
    expect(a).toHaveProperty("id");
    expect(b).toHaveProperty("id");
    await assignToTeam(env.DB, "p-ada", (a as { id: string }).id);
    await assignToTeam(env.DB, "p-bob", (b as { id: string }).id);
    const page = (await getTournamentPage(env.DB, "t1"))!;
    expect(page.teams.map((t) => t.name).sort()).toEqual(["Bleu", "Rouge"]);
    expect(page.participants.every((p) => p.teamId)).toBe(true);
    expect((await getTournamentPage(env.DB, "t2"))!.teams).toEqual([]);
  });

  it("keeps a person in one Sunday Team at most", async () => {
    const a = (await createTeam(env.DB, "t1", "Rouge")) as { id: string };
    const b = (await createTeam(env.DB, "t1", "Bleu")) as { id: string };
    await assignToTeam(env.DB, "p-ada", a.id);
    await assignToTeam(env.DB, "p-ada", b.id);
    expect(await teamsOf()).toContainEqual(["p-ada", b.id]);
    await assignToTeam(env.DB, "p-ada", null);
    expect(await teamsOf()).toContainEqual(["p-ada", null]);
  });

  it("refuses a Sunday Team of another Sunday Tournament", async () => {
    const other = (await createTeam(env.DB, "t2", "Vert")) as { id: string };
    expect(await assignToTeam(env.DB, "p-ada", other.id)).toEqual({ error: "team" });
    expect(await assignToTeam(env.DB, "nope", other.id)).toEqual({ error: "participation" });
    expect(await createTeam(env.DB, "nope", "x")).toEqual({ error: "tournament" });
    expect(await createTeam(env.DB, "t1", "  ")).toEqual({ error: "teamName" });
  });

  it("frees its participations when a Sunday Team is deleted", async () => {
    const a = (await createTeam(env.DB, "t1", "Rouge")) as { id: string };
    await assignToTeam(env.DB, "p-ada", a.id);
    expect(await deleteTeam(env.DB, a.id)).toEqual({});
    expect(await teamsOf()).toContainEqual(["p-ada", null]);
    expect(await deleteTeam(env.DB, a.id)).toEqual({ error: "team" });
  });

  it("leaves a Sunday Team when the participation is removed", async () => {
    const a = (await createTeam(env.DB, "t1", "Rouge")) as { id: string };
    await assignToTeam(env.DB, "p-ada", a.id);
    await removeParticipation(env.DB, "p-ada");
    expect(await teamsOf()).toEqual([["p-bob", null]]);
  });

  it("shows Sunday Teams to Admins only", async () => {
    const a = (await createTeam(env.DB, "t1", "Rouge")) as { id: string };
    await assignToTeam(env.DB, "p-ada", a.id);
    const seen = await listParticipantNames(env.DB, "s");
    expect(JSON.stringify(seen)).not.toContain("Rouge");
    expect(JSON.stringify(seen)).not.toContain(a.id);
    try {
      await pageLoader({ request: new Request("https://example.test/x"), params: { id: "t1" }, context: {} } as never);
      throw new Error("no redirect");
    } catch (e) {
      expect((e as Response).headers.get("location")).toBe("/sign-in");
    }
  });
});
