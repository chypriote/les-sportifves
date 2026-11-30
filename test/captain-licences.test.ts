import { beforeEach, describe, expect, it } from "vitest";
import { licences, teamPlayers, teams } from "../app/db/schema";
import { loader } from "../app/routes/captain-licences";
import { db, resetDb, addCurrentSeason, addPerson, addMembership, callLoader } from "./harness";

const load = (email: string | null) => callLoader(loader, { path: "/licences", email });

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
  for (const id of ["cap5", "cap7", "plain"]) {
    await addPerson({ id });
    await addMembership(id, "2026-27");
  }
  await db.insert(teams).values([
    { id: "t5", seasonId: "2026-27", name: "Aigles", format: "five", captainId: "cap5" },
    { id: "t7", seasonId: "2026-27", name: "Condors", format: "seven", captainId: "cap7" },
  ]);
  await db.insert(teamPlayers).values([{ teamId: "t7", personId: "plain" }]);
  await db.insert(licences).values([
    { number: "L2", personId: "plain", firstName: "Zoé", surname: "Zed", state: "Active", validFrom: "2020-01-01", validUntil: "2020-12-31", email: "z@x.org", phone: "0600000000", birthDate: "1990-01-01", city: "Lyon" },
    { number: "L3", personId: "cap5", firstName: "Bob", surname: "Bee", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31" },
    { number: "L1", personId: null, firstName: "Ana", surname: "Abe", state: "Active", validFrom: "2026-09-01", validUntil: "2027-08-31", email: "a@x.org" },
  ]);
});

describe("Licences for a 7-a-side Captain", () => {
  it("lists the own Team first, then every other Licence with its Team, both sorted A-Z", async () => {
    const data = (await load("cap7@example.org")) as { team: unknown; others: unknown };
    expect(data.team).toEqual({ name: "Condors", players: [{ number: "L2", firstName: "Zoé", surname: "Zed" }] });
    expect(data.others).toEqual([
      { number: "L1", firstName: "Ana", surname: "Abe", team: null },
      { number: "L3", firstName: "Bob", surname: "Bee", team: "Aigles" },
    ]);
  });

  it("is closed to a 5-a-side Captain, an Adherent and a signed-out visitor", async () => {
    expect(((await load("cap5@example.org")) as Response).status).toBe(403);
    expect(((await load("plain@example.org")) as Response).status).toBe(403);
    expect(((await load(null)) as Response).status).toBe(401);
  });
});
