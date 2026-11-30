import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import {
  fields,
  memberships,
  payments,
  people,
  seasons,
  settings,
  sundayTournaments,
  tournamentParticipations,
  waitListEntries,
} from "../app/db/schema";
import { createHelloAssoClient } from "../app/helloasso.server";
import { paymentsOfPerson, proRataFor } from "../app/payments.server";
import { loader as adminLoader } from "../app/routes/admin-tournaments";
import { loader as tournamentsLoader } from "../app/routes/tournaments";
import { deleteField } from "../app/fields.server";
import { firstSundays, formSlugFromLink, nextTournamentId, splitTournaments } from "../app/tournaments";
import {
  addParticipant,
  ensureTournaments,
  getTournamentFieldId,
  getTournamentPage,
  importParticipations,
  listParticipantNames,
  listTournaments,
  listTournamentsWithCounts,
  removeParticipation,
  setTournamentField,
  updateTournament,
} from "../app/tournaments.server";
import orders from "./fixtures/helloasso-event-orders.json";

const db = drizzle(env.DB);

function recordedFetch(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/oauth2/token")) return Response.json({ access_token: "tok" });
    const first = url.searchParams.get("pageIndex") === "1";
    // the second form holds a second payment of Katherine
    if (url.pathname.includes("/forms/Event/tournoi-oct-paiement/")) {
      return Response.json({ data: first ? [orders.data[1]].map((o) => ({ ...o, payments: [{ ...o.payments[0], id: 7003 }] })) : [] });
    }
    return Response.json({ data: first ? orders.data : [] });
  }) as typeof fetch;
}

const client = () => createHelloAssoClient({ clientId: "id", clientSecret: "secret", organizationSlug: "asso" }, recordedFetch());

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [settings, waitListEntries, tournamentParticipations, payments, sundayTournaments, memberships, people, fields, seasons]) {
    await db.delete(table);
  }
  await db.insert(seasons).values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(fields).values([
    { id: "away", name: "Away", address: "x" },
    { id: "gym", name: "Gymnase", address: "y", isUsed: true, fiveASide: true },
  ]);
  await db.insert(people).values({ id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org" });
  await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27" });
});

describe("first Sundays", () => {
  it("lists the first Sunday of each month of the Season", () => {
    expect(firstSundays("2026-09-01", "2027-06-30").map((s) => s.date)).toEqual([
      "2026-09-06",
      "2026-10-04",
      "2026-11-01",
      "2026-12-06",
      "2027-01-03",
      "2027-02-07",
      "2027-03-07",
      "2027-04-04",
      "2027-05-02",
      "2027-06-06",
    ]);
  });

  it("leaves out a first Sunday outside the Season dates", () => {
    expect(firstSundays("2026-09-10", "2026-11-02").map((s) => s.date)).toEqual(["2026-10-04", "2026-11-01"]);
  });
});

describe("Sunday Tournaments of a Season", () => {
  it("are made once per month, on a used 5-a-side Field", async () => {
    await ensureTournaments(env.DB, "2026-27");
    await ensureTournaments(env.DB, "2026-27");
    const all = await listTournaments(env.DB, "2026-27");
    expect(all).toHaveLength(10);
    expect(all[0]).toMatchObject({ date: "2026-09-06", fieldId: "gym", status: "scheduled" });
  });

  it("are not made again once an Admin moved or cancelled one", async () => {
    const [first, second] = await listTournaments(env.DB, "2026-27");
    expect(await updateTournament(env.DB, first.id, { date: "2026-09-13", status: "scheduled", registrationFormLink: "", paymentFormLink: "" })).toEqual({});
    expect(await updateTournament(env.DB, second.id, { date: second.date, status: "cancelled", registrationFormLink: "", paymentFormLink: "" })).toEqual({});
    const all = await listTournaments(env.DB, "2026-27");
    expect(all).toHaveLength(10);
    expect(all[0]).toMatchObject({ date: "2026-09-13", fieldId: "gym" });
    expect(all[1].status).toBe("cancelled");
  });

  it("link two forms by their HelloAsso links, and refuse bad values", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    const base = { date: t.date, status: "scheduled", registrationFormLink: "", paymentFormLink: "" };
    const link = (slug: string) => `https://www.helloasso.com/associations/asso/evenements/${slug}`;
    expect(await updateTournament(env.DB, t.id, { ...base, registrationFormLink: ` ${link("Form-1")}/?utm=x `, paymentFormLink: link("form-2") })).toEqual({});
    expect((await listTournaments(env.DB, "2026-27"))[0]).toMatchObject({ registrationFormSlug: "form-1", paymentFormSlug: "form-2" });
    for (const bad of ["form-1", "bad slug", "https://example.org/associations/asso/evenements/form-1", "http://www.helloasso.com/associations/asso/evenements/form-1", "https://www.helloasso.com/associations/asso/adhesions/form-1"]) {
      expect(await updateTournament(env.DB, t.id, { ...base, registrationFormLink: bad })).toEqual({ error: "formLink" });
    }
    expect((await listTournaments(env.DB, "2026-27"))[0]).toMatchObject({ registrationFormSlug: "form-1" });
    expect(await updateTournament(env.DB, t.id, base)).toEqual({});
    expect((await listTournaments(env.DB, "2026-27"))[0]).toMatchObject({ registrationFormSlug: null, paymentFormSlug: null });
    expect(await updateTournament(env.DB, t.id, { ...base, date: "soon" })).toEqual({ error: "date" });
    expect(await updateTournament(env.DB, t.id, { ...base, status: "x" })).toEqual({ error: "status" });
    expect(await updateTournament(env.DB, "nope", base)).toEqual({ error: "tournament" });
  });
});

describe("the admin Tournament table", () => {
  it("marks the next scheduled Tournament", () => {
    const list = [
      { id: "a", date: "2026-09-06", status: "scheduled" },
      { id: "b", date: "2026-10-04", status: "cancelled" },
      { id: "c", date: "2026-11-01", status: "scheduled" },
    ];
    expect(nextTournamentId(list, "2026-09-06")).toBe("a");
    expect(nextTournamentId(list, "2026-09-07")).toBe("c");
    expect(nextTournamentId(list, "2026-11-02")).toBeNull();
  });

  it("counts participants and the Wait List", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    await addParticipant(env.DB, t.id, "ada");
    await db.insert(waitListEntries).values({ id: "w1", tournamentId: t.id, personId: "ada", registeredAt: "2026-09-01T10:00:00Z" });
    const [row] = await listTournamentsWithCounts(env.DB, "2026-27");
    expect(row).toMatchObject({ participantCount: 1, waitingCount: 1 });
  });
});

describe("the Tournament Field setting", () => {
  it("moves upcoming Sunday Tournaments and leaves past ones", async () => {
    await db.insert(fields).values({ id: "park", name: "Parc", address: "z", isUsed: true, fiveASide: true });
    await ensureTournaments(env.DB, "2026-27");
    expect(await setTournamentField(env.DB, "park", "2026-11-15")).toEqual({});
    const all = await listTournaments(env.DB, "2026-27");
    expect(all.filter((t) => t.date < "2026-11-15").map((t) => t.fieldId)).toEqual(["gym", "gym", "gym"]);
    expect(all.filter((t) => t.date >= "2026-11-15").every((t) => t.fieldId === "park")).toBe(true);
    expect(await getTournamentFieldId(env.DB)).toBe("park");
  });

  it("is used for Sunday Tournaments made later", async () => {
    await db.insert(fields).values({ id: "park", name: "Parc", address: "z", isUsed: true, fiveASide: true });
    await setTournamentField(env.DB, "park");
    await ensureTournaments(env.DB, "2026-27");
    expect((await listTournaments(env.DB, "2026-27")).every((t) => t.fieldId === "park")).toBe(true);
  });

  it("takes only a Field the association uses", async () => {
    expect(await setTournamentField(env.DB, "away")).toEqual({ error: "field" });
    expect(await setTournamentField(env.DB, "nope")).toEqual({ error: "field" });
    expect(await getTournamentFieldId(env.DB)).toBeNull();
  });

  it("blocks the delete of a Field that a Sunday Tournament uses", async () => {
    await ensureTournaments(env.DB, "2026-27");
    expect(await deleteField(env.DB, "admin", "gym")).toEqual({ error: "fieldInUse" });
    expect(await deleteField(env.DB, "admin", "away")).toEqual({});
    expect(await db.select().from(fields).where(eq(fields.id, "gym"))).toHaveLength(1);
  });
});

describe("HelloAsso form links", () => {
  it("reads the slug of an event form link", () => {
    expect(formSlugFromLink("https://helloasso.com/associations/asso/evenements/tournoi-oct")).toBe("tournoi-oct");
    expect(formSlugFromLink("https://www.helloasso.com/associations/asso/evenements/tournoi-oct/")).toBe("tournoi-oct");
    expect(formSlugFromLink("https://www.helloasso.com/associations/asso")).toBeNull();
    expect(formSlugFromLink("tournoi-oct")).toBeNull();
  });
});

describe("import", () => {
  async function linked(form2 = "") {
    const [t] = await listTournaments(env.DB, "2026-27");
    await updateTournament(env.DB, t.id, { date: t.date, status: "scheduled", registrationFormLink: "https://www.helloasso.com/associations/asso/evenements/tournoi-oct-inscription", paymentFormLink: form2 && `https://www.helloasso.com/associations/asso/evenements/${form2}` });
    return t.id;
  }

  it("makes one Payment and one Participation per payer, matched by email, and a Tournament Guest for a stranger", async () => {
    const id = await linked();
    expect(await importParticipations(env.DB, client(), id)).toEqual({ created: 2, guests: 1, skipped: 0, ambiguous: 0 });
    const page = await getTournamentPage(env.DB, id);
    expect(page?.participants.map((p) => [p.firstName, p.email, p.amountCents])).toEqual([
      ["Katherine", "katherine@example.org", 800],
      ["Ada", "ada@example.org", 800],
    ]);
    const all = await db.select().from(payments);
    expect(all.every((p) => p.tournamentId === id)).toBe(true);
    // a man on the free Wait List paid nothing, so he is not a participant
    expect((await db.select().from(people).where(eq(people.email, "free@example.org")))).toHaveLength(0);
  });

  it("creates nothing twice, and keeps what an Admin removed", async () => {
    const id = await linked();
    await importParticipations(env.DB, client(), id);
    const [row] = await db.select().from(tournamentParticipations).where(eq(tournamentParticipations.personId, "ada"));
    await removeParticipation(env.DB, row.id);
    expect(await importParticipations(env.DB, client(), id)).toEqual({ created: 0, guests: 0, skipped: 2, ambiguous: 0 });
    expect(await db.select().from(payments)).toHaveLength(2);
    expect(await db.select().from(tournamentParticipations)).toHaveLength(1);
    expect(await db.select().from(people)).toHaveLength(2);
  });

  it("reads both forms, and a person who paid twice has one Participation", async () => {
    const id = await linked("tournoi-oct-paiement");
    expect(await importParticipations(env.DB, client(), id)).toEqual({ created: 3, guests: 1, skipped: 0, ambiguous: 0 });
    expect(await db.select().from(tournamentParticipations)).toHaveLength(2);
    expect(await db.select().from(payments)).toHaveLength(3);
  });

  it("leaves a payer whose email belongs to two people to an Admin", async () => {
    const id = await linked();
    await db.insert(people).values({ id: "x", firstName: "X", surname: "Y", payerEmails: ["katherine@example.org"] });
    await db.insert(people).values({ id: "z", firstName: "Z", surname: "Y", payerEmails: ["katherine@example.org"] });
    expect(await importParticipations(env.DB, client(), id)).toEqual({ created: 1, guests: 0, skipped: 0, ambiguous: 1 });
  });

  it("needs a form", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    expect(await importParticipations(env.DB, client(), t.id)).toEqual({ error: "formSlug" });
    expect(await importParticipations(env.DB, client(), "nope")).toEqual({ error: "tournament" });
  });

  it("keeps the history of a Tournament Guest who becomes an Adherent", async () => {
    const id = await linked();
    await importParticipations(env.DB, client(), id);
    const [guest] = await db.select().from(people).where(eq(people.email, "katherine@example.org"));
    await db.insert(memberships).values({ id: "m2", personId: guest.id, seasonId: "2026-27" });
    expect(await db.select().from(tournamentParticipations).where(eq(tournamentParticipations.personId, guest.id))).toHaveLength(1);
  });

  it("does not count towards a Membership pro rata", async () => {
    const id = await linked();
    await importParticipations(env.DB, client(), id);
    await db.update(memberships).set({ endDate: "2027-01-01" }).where(eq(memberships.personId, "ada"));
    expect(await proRataFor(env.DB, "ada")).toEqual({});
  });
});

describe("by hand", () => {
  it("an Admin adds a person once and removes a Participation", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    expect(await addParticipant(env.DB, t.id, "ada")).toEqual({});
    expect(await addParticipant(env.DB, t.id, "ada")).toEqual({});
    expect(await addParticipant(env.DB, t.id, "nope")).toEqual({ error: "person" });
    expect(await addParticipant(env.DB, "nope", "ada")).toEqual({ error: "tournament" });
    const [row] = await db.select().from(tournamentParticipations);
    expect(await db.select().from(tournamentParticipations)).toHaveLength(1);
    expect(await removeParticipation(env.DB, row.id)).toEqual({});
    expect(await removeParticipation(env.DB, row.id)).toEqual({ error: "participation" });
  });
});

describe("what people see", () => {
  it("gives Adherents the names only, for scheduled Sunday Tournaments", async () => {
    const [t, c] = await listTournaments(env.DB, "2026-27");
    await addParticipant(env.DB, t.id, "ada");
    await updateTournament(env.DB, c.id, { date: c.date, status: "cancelled", registrationFormLink: "", paymentFormLink: "" });
    const seen = await listParticipantNames(env.DB, "2026-27");
    expect(seen).toHaveLength(9);
    expect(seen[0].participants).toEqual(["Ada L."]);
    expect(JSON.stringify(seen)).not.toContain("example.org");
  });

  it("never shows the Wait List", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    await db.insert(people).values({ id: "waiting", firstName: "Wanda", surname: "Waiting", email: "wanda@example.org" });
    await db.insert(waitListEntries).values({ id: "w1", tournamentId: t.id, personId: "waiting", registeredAt: "2026-09-01T10:00:00Z" });
    expect(JSON.stringify(await listParticipantNames(env.DB, "2026-27"))).not.toContain("Wanda");
  });

  it("splits Tournaments into next, last and earlier", () => {
    const days = ["2026-09-06", "2026-10-04", "2026-11-01", "2026-12-06"].map((date) => ({ date }));
    expect(splitTournaments(days, "2026-11-15")).toEqual({ next: days[3], last: days[2], earlier: [days[1], days[0]] });
    expect(splitTournaments(days, "2026-11-01").next).toEqual(days[2]);
    expect(splitTournaments(days, "2026-01-01")).toEqual({ next: days[0], last: null, earlier: [] });
    expect(splitTournaments(days, "2027-01-01")).toEqual({ next: null, last: days[3], earlier: [days[2], days[1], days[0]] });
  });

  it("gives a Tournament Guest the short form too", async () => {
    await db.insert(people).values({ id: "guest", firstName: "Gus", surname: "Visitor", email: "gus@example.org" });
    const [t] = await listTournaments(env.DB, "2026-27");
    await addParticipant(env.DB, t.id, "guest");
    expect((await listParticipantNames(env.DB, "2026-27"))[0].participants).toEqual(["Gus V."]);
  });

  it("gives an Adherent their own Sunday Tournament Payments", async () => {
    const [t] = await listTournaments(env.DB, "2026-27");
    await updateTournament(env.DB, t.id, { date: t.date, status: "scheduled", registrationFormLink: "https://www.helloasso.com/associations/asso/evenements/tournoi-oct-inscription", paymentFormLink: "" });
    await importParticipations(env.DB, client(), t.id);
    expect(await paymentsOfPerson(env.DB, "ada")).toMatchObject([{ amountCents: 800, tournamentDate: t.date }]);
  });

  it("keeps the pages for the right people", async () => {
    const run = async (fn: (a: never) => unknown) => {
      try {
        return await fn({ request: new Request("https://example.test/x"), params: {}, context: {} } as never);
      } catch (e) {
        return e as Response;
      }
    };
    expect(((await run(adminLoader)) as Response).headers.get("location")).toBe("/sign-in");
    expect(((await run(tournamentsLoader)) as Response).headers.get("location")).toBe("/sign-in");
  });
});
