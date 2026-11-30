import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { mondayInvitations, mondayRegistrations, mondaySessions } from "../app/db/schema";
import { paymentFields } from "../app/payments.server";
import { action as sessionsAction } from "../app/routes/sessions";
import { inviteFirstTyped, setDefaultInvitations } from "../app/sessions.server";
import { addCurrentSeason, addMembership, addPerson, callAction, db, formData, resetDb } from "./harness";

const invited = async () => (await db.select().from(mondayInvitations)).length;

describe("the number of Invitations of \"invite the first\"", () => {
  beforeEach(async () => {
    await resetDb();
    const season = await addCurrentSeason();
    await db.insert(mondaySessions).values({ id: "a", seasonId: season, date: "2026-09-07" });
    for (const [i, id] of ["ada", "bob", "cy"].entries()) {
      await addPerson({ id });
      await addMembership(id, season);
      await db.insert(mondayRegistrations).values({ id: `a-${id}`, sessionId: "a", personId: id, createdAt: `2026-09-01T10:00:0${i}.000Z` });
    }
    await setDefaultInvitations(env.DB, 2);
  });

  it("is the default number when no number is typed", async () => {
    expect(await inviteFirstTyped(env.DB, "a", "")).toEqual({});
    expect(await invited()).toBe(2);
  });

  it("is the typed number", async () => {
    expect(await inviteFirstTyped(env.DB, "a", "1")).toEqual({});
    expect(await invited()).toBe(1);
  });

  it("gives an error and changes nothing when the typed number is wrong", async () => {
    await inviteFirstTyped(env.DB, "a", "3");
    for (const typed of ["x", "-1", "2.5"]) expect(await inviteFirstTyped(env.DB, "a", typed)).toEqual({ error: "invitationCount" });
    expect(await invited()).toBe(3);
  });
});

describe("the type of a Payment on the Payments page", () => {
  const fields = (more: Record<string, string>) => paymentFields(formData({ amount: "8", paidAt: "2026-10-02", ...more }));

  it("is a Membership Fee unless the form says Sunday Tournament", () => {
    expect(fields({})).toEqual({ value: { amountCents: 800, paidAt: "2026-10-02", tournamentId: null } });
    expect(fields({ type: "fee", tournamentId: "t1" })).toEqual({ value: { amountCents: 800, paidAt: "2026-10-02", tournamentId: null } });
  });

  it("is for the chosen Sunday Tournament", () => {
    expect(fields({ type: "tournament", tournamentId: "t1" })).toEqual({ value: { amountCents: 800, paidAt: "2026-10-02", tournamentId: "t1" } });
  });

  it("gives an error when no Sunday Tournament is chosen", () => {
    expect(fields({ type: "tournament" })).toEqual({ error: "tournament" });
  });
});

describe("a form with an unknown intent", () => {
  it("gets a 400 answer", async () => {
    await resetDb();
    await addPerson({ id: "boss", isAdmin: true });
    const answer = (await callAction(sessionsAction, { intent: "nope" }, { email: "boss@example.org" })) as Response;
    expect(answer.status).toBe(400);
  });
});
