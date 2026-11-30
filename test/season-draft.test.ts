import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, people, seasons, teamPlayers, teams } from "../app/db/schema";
import { draftPool, seasonTeams } from "../app/seasons.server";
import { assignPlayer, toggleCaptain } from "../app/teams.server";

const db = drizzle(env.DB);
const S = "2027-28";
const move = (personId: string, teamId: string | null, format: "five" | "seven" = "five") => assignPlayer(env.DB, { seasonId: S, format, personId, teamId });
const teamOf = async (id: string) => (await seasonTeams(env.DB, S)).find((t) => t.id === id)!;

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [teamPlayers, teams, memberships, people, seasons]) await db.delete(table);
  await db.insert(seasons).values({ id: S, name: S, startDate: "2027-09-01", endDate: "2028-06-30", isDraft: true });
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L", gender: "woman" },
    { id: "bob", firstName: "Bob", surname: "K", gender: "man" },
    { id: "cyd", firstName: "Cyd", surname: "M" },
    { id: "out", firstName: "Out", surname: "N" },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "ada", seasonId: S, playerLevel: 4, regularity: "often", fiveASide: true },
    { id: "m2", personId: "bob", seasonId: S },
    { id: "m3", personId: "cyd", seasonId: S },
  ]);
  await db.insert(teams).values([
    { id: "f1", seasonId: S, name: "Lions", format: "five" },
    { id: "f2", seasonId: S, name: "Pumas", format: "five" },
    { id: "s1", seasonId: S, name: "Tigers", format: "seven" },
  ]);
});

describe("Draft Season board", () => {
  it("gives the pool each person's gender, Player Level and Régularité", async () => {
    const by = Object.fromEntries((await draftPool(env.DB, S)).map((p) => [p.personId, p]));
    expect(by.ada).toMatchObject({ gender: "woman", playerLevel: 4, regularity: "often" });
    expect(by.bob).toMatchObject({ gender: "man", playerLevel: null, regularity: null });
  });

  it("gives the pool each person's Membership Formats", async () => {
    const by = Object.fromEntries((await draftPool(env.DB, S)).map((p) => [p.personId, p]));
    expect(by.ada).toMatchObject({ fiveASide: true, sevenASide: false });
    expect(by.bob).toMatchObject({ fiveASide: false, sevenASide: false });
  });

  it("moves a person from the pool into a Team, between Teams, and back to the pool", async () => {
    expect(await move("ada", "f1")).toEqual({});
    expect((await teamOf("f1")).playerIds).toEqual(["ada"]);
    expect(await move("ada", "f2")).toEqual({});
    expect((await teamOf("f1")).playerIds).toEqual([]);
    expect((await teamOf("f2")).playerIds).toEqual(["ada"]);
    expect(await move("ada", null)).toEqual({});
    expect((await teamOf("f2")).playerIds).toEqual([]);
  });

  it("keeps a person in one Team per format: a 5-a-side move leaves the 7-a-side Team alone", async () => {
    await move("ada", "s1", "seven");
    await move("ada", "f1");
    await move("ada", "f2");
    expect((await teamOf("s1")).playerIds).toEqual(["ada"]);
    expect((await teamOf("f1")).playerIds).toEqual([]);
  });

  it("refuses a person with no Membership and a Team of another format", async () => {
    expect(await move("out", "f1")).toEqual({ error: "playerNoMembership" });
    expect(await move("ada", "s1")).toEqual({ error: "teamNotFound" });
  });

  it("makes a Captain, replaces it on 5-a-side, and clears it when the person leaves the Team", async () => {
    await move("ada", "f1");
    await move("bob", "f1");
    expect(await toggleCaptain(env.DB, "f1", "ada")).toEqual({});
    expect((await teamOf("f1")).captainIds).toEqual(["ada"]);
    expect(await toggleCaptain(env.DB, "f1", "bob")).toEqual({});
    expect((await teamOf("f1")).captainIds).toEqual(["bob"]);
    await move("bob", "f2");
    expect((await teamOf("f1")).captainIds).toEqual([]);
    expect(await toggleCaptain(env.DB, "f1", "cyd")).toEqual({ error: "notInTeam" });
  });

  it("allows two Captains on a 7-a-side Team and refuses a third", async () => {
    for (const id of ["ada", "bob", "cyd"]) await move(id, "s1", "seven");
    await toggleCaptain(env.DB, "s1", "ada");
    await toggleCaptain(env.DB, "s1", "bob");
    expect((await teamOf("s1")).captainIds).toEqual(["ada", "bob"]);
    expect(await toggleCaptain(env.DB, "s1", "cyd")).toEqual({ error: "captainFull" });
    await toggleCaptain(env.DB, "s1", "ada");
    expect((await teamOf("s1")).captainIds).toEqual(["bob"]);
    const [row] = await db.select().from(teams).where(eq(teams.id, "s1"));
    expect(row.captainId).toBe("bob");
  });
});
