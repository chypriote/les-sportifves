import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { sessionLeads, teams } from "../app/db/schema";
import { loader as licencesLoader } from "../app/routes/captain-licences";
import { action as sessionAction } from "../app/routes/session";
import { can, viewerFor, type Right } from "../app/session.server";
import { addCurrentSeason, addMembership, addPerson, addSeason, callAction, callLoader, db, resetDb } from "./harness";

const TODAY = "2026-11-29";
const S = "2026-27";

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
  await addSeason({ id: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  for (const id of ["plain", "cap5", "cap7", "second7", "lead"]) {
    await addPerson({ id });
    await addMembership(id, S);
  }
  await addPerson({ id: "former" });
  await addMembership("former", "2025-26");
  await addPerson({ id: "ended" });
  await addMembership("ended", S, { endDate: "2026-10-01" });
  await addPerson({ id: "boss", isAdmin: true });
  await db.insert(teams).values([
    { id: "t5", seasonId: S, name: "Aigles", format: "five", captainId: "cap5" },
    { id: "t7", seasonId: S, name: "Condors", format: "seven", captainId: "cap7", captain2Id: "second7" },
    { id: "old7", seasonId: "2025-26", name: "Anciens", format: "seven", captainId: "plain" },
  ]);
  await db.insert(sessionLeads).values({ personId: "lead", seasonId: S });
});

const rightsOf = async (id: string) => {
  const viewer = await viewerFor(env.DB, `${id}@example.org`, TODAY);
  return (["adherent", "admin", "licences", "sessions"] as Right[]).filter((right) => can(viewer, right));
};

describe("the viewer module", () => {
  it("gives each viewer its rights", async () => {
    expect(await rightsOf("nobody")).toEqual([]);
    expect(await rightsOf("former")).toEqual([]);
    expect(await rightsOf("ended")).toEqual([]);
    expect(await rightsOf("plain")).toEqual(["adherent"]);
    expect(await rightsOf("cap5")).toEqual(["adherent"]);
    expect(await rightsOf("cap7")).toEqual(["adherent", "licences"]);
    expect(await rightsOf("second7")).toEqual(["adherent", "licences"]);
    expect(await rightsOf("lead")).toEqual(["adherent", "sessions"]);
    expect(await rightsOf("boss")).toEqual(["adherent", "admin", "licences", "sessions"]);
  });

  it("gives a signed-out person no right", () => {
    for (const right of ["adherent", "admin", "licences", "sessions"] as Right[]) expect(can(null, right)).toBe(false);
  });

  it("says who the person is", async () => {
    expect(await viewerFor(env.DB, "nobody@example.org", TODAY)).toEqual({ view: "visitor", personId: null, isSevenCaptain: false, isSessionLead: false });
    expect(await viewerFor(env.DB, "former@example.org", TODAY)).toEqual({ view: "visitor", personId: "former", isSevenCaptain: false, isSessionLead: false });
    expect(await viewerFor(env.DB, "CAP7@example.org", TODAY)).toEqual({ view: "adherent", personId: "cap7", isSevenCaptain: true, isSessionLead: false });
    expect(await viewerFor(env.DB, "lead@example.org", TODAY)).toEqual({ view: "adherent", personId: "lead", isSevenCaptain: false, isSessionLead: true });
    expect(await viewerFor(env.DB, "boss@example.org", TODAY)).toMatchObject({ view: "admin", personId: "boss" });
  });

  it("answers 401 to a signed-out person and 403 to a person with no right", async () => {
    const status = async (email: string | null) => ((await callLoader(licencesLoader, { path: "/licences", email })) as Response).status;
    expect(await status(null)).toBe(401);
    expect(await status("former@example.org")).toBe(403);
    expect(await status("cap5@example.org")).toBe(403);
    expect(await callLoader(licencesLoader, { path: "/licences", email: "cap7@example.org" })).not.toBeInstanceOf(Response);
  });

  it("refuses the cancel of a Monday Session to a Session Lead", async () => {
    const cancel = (email: string) => callAction(sessionAction, { intent: "cancel" }, { path: "/admin/lundi/x", email, params: { id: "x" } });
    expect(((await cancel("lead@example.org")) as Response).status).toBe(403);
    expect(((await cancel("plain@example.org")) as Response).status).toBe(403);
  });
});
