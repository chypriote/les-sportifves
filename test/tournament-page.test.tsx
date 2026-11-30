import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { GenderMark, LevelPill } from "../app/components/Marks";
import { memberships, people, seasons, sundayTeams, sundayTournaments, tournamentParticipations, waitListEntries } from "../app/db/schema";
import type { Mail, Mailer } from "../app/mail.server";
import { setTeamCount } from "../app/sunday-teams.server";
import { getTournamentPage } from "../app/tournaments.server";
import { rankReasons } from "../app/wait-list";
import { getWaitList, replaceInvited } from "../app/wait-list.server";

const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [waitListEntries, tournamentParticipations, sundayTeams, sundayTournaments, memberships, people, seasons]) await db.delete(table);
  await db.insert(seasons).values({ id: "s", name: "s", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(sundayTournaments).values({ id: "t1", seasonId: "s", month: "2026-10", date: "2026-10-04", paymentFormSlug: "pay" });
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org", gender: "woman" },
    { id: "guest", firstName: "Guy", surname: "Guest", email: "guy@example.org", gender: "man" },
  ]);
  await db.insert(memberships).values({ id: "m", personId: "ada", seasonId: "s" });
  await db.insert(tournamentParticipations).values([
    { id: "p-ada", tournamentId: "t1", personId: "ada", level: "confirmed", playWith: "Guy" },
    { id: "p-guest", tournamentId: "t1", personId: "guest" },
  ]);
});

describe("participations on the page", () => {
  it("tells an Adherent from a Tournament Guest and carries level and the play-with text", async () => {
    const rows = (await getTournamentPage(env.DB, "t1"))!.participants;
    const ada = rows.find((p) => p.id === "p-ada")!;
    const guest = rows.find((p) => p.id === "p-guest")!;
    expect([ada.isAdherent, ada.level, ada.playWith, ada.gender]).toEqual([true, "confirmed", "Guy", "woman"]);
    expect([guest.isAdherent, guest.level]).toEqual([false, null]);
  });
});

describe("number of Sunday Teams", () => {
  const names = async () => (await db.select().from(sundayTeams).where(eq(sundayTeams.tournamentId, "t1"))).map((t) => t.name).sort();

  it("makes 4, then 5, then goes back to 4 and sends the removed team's people to no team", async () => {
    await setTeamCount(env.DB, "t1", 4);
    expect(await names()).toHaveLength(4);
    await setTeamCount(env.DB, "t1", 5);
    expect(await names()).toEqual(["Équipe 1", "Équipe 2", "Équipe 3", "Équipe 4", "Équipe 5"]);
    const fifth = (await db.select().from(sundayTeams).where(eq(sundayTeams.name, "Équipe 5")))[0];
    await db.update(tournamentParticipations).set({ teamId: fifth.id }).where(eq(tournamentParticipations.id, "p-ada"));
    await setTeamCount(env.DB, "t1", 4);
    expect(await names()).toHaveLength(4);
    expect((await getTournamentPage(env.DB, "t1"))!.participants.every((p) => p.teamId === null)).toBe(true);
  });

  it("refuses any other number", async () => {
    expect(await setTeamCount(env.DB, "t1", 3)).toEqual({ error: "teamCount" });
    expect(await setTeamCount(env.DB, "nope", 4)).toEqual({ error: "tournament" });
  });
});

describe("Wait List reasons and invite-next", () => {
  const w = (id: string, carriedOver: boolean, sundays: number) => ({ id, carriedOver, sundays, registeredAt: "2026-09-01" });

  it("gives each rank its reason", () => {
    expect(rankReasons([w("a", true, 3), w("b", false, 0), w("c", false, 2), w("d", false, 2)])).toEqual(["notPicked", "fewest", "earliest", "earliest"]);
  });

  it("removes a man who did not pay and invites the next one", async () => {
    await db.insert(people).values(["x", "y", "z"].map((id) => ({ id, firstName: id, surname: "Man", email: `${id}@example.org`, gender: "man" as const })));
    await db.insert(waitListEntries).values([
      { id: "ex", tournamentId: "t1", personId: "x", registeredAt: "2026-09-01", status: "invited" },
      { id: "ey", tournamentId: "t1", personId: "y", registeredAt: "2026-09-02" },
      { id: "ez", tournamentId: "t1", personId: "z", registeredAt: "2026-09-03" },
    ]);
    const sent: Mail[] = [];
    const mailer: Mailer = { async send(m) { sent.push(m); } };
    expect(await replaceInvited(env.DB, mailer, "t1", "ex", "https://pay")).toEqual({ invited: 1, noEmail: 0 });
    expect(sent.map((m) => m.to)).toEqual(["y@example.org"]);
    const list = (await getWaitList(env.DB, "t1"))!;
    expect(list.invited.map((e) => e.personId)).toEqual(["y"]);
    expect(list.waiting.map((e) => e.personId)).toEqual(["z"]);
  });

  it("marks an invited man who paid", async () => {
    await db.insert(waitListEntries).values({ id: "eg", tournamentId: "t1", personId: "guest", registeredAt: "2026-09-01", status: "invited" });
    expect((await getWaitList(env.DB, "t1"))!.invited[0].paid).toBe(true);
  });
});

describe("marks", () => {
  it("shows ♀ and ♂ and the level short word with the full word as tooltip", () => {
    expect(renderToString(<GenderMark gender="non_binary_woman" />)).toContain("♀");
    expect(renderToString(<GenderMark gender="man" />)).toContain("♂");
    expect(renderToString(<GenderMark gender={null} />)).toBe("");
    const html = renderToString(
      <MemoryRouter>
        <LevelPill level="intermediate" />
      </MemoryRouter>,
    );
    expect(html).toContain("Inter.");
    expect(html).toContain('data-tip="Intermédiaire"');
  });
});
