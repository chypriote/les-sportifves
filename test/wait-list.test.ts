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
  sundayTournaments,
  tournamentParticipations,
  waitListEntries,
} from "../app/db/schema";
import type { HelloAssoClient, HelloAssoRegistration } from "../app/helloasso.server";
import type { Mail, Mailer } from "../app/mail.server";
import { loader as tournamentLoader } from "../app/routes/admin-tournament";
import { getWaitList, importWaitList, inviteFromWaitList, removeFromWaitList } from "../app/wait-list.server";
import { invitationMail, orderWaitList } from "../app/wait-list";

const db = drizzle(env.DB);

const reg = (id: string, email: string, registeredAt: string, free = true): HelloAssoRegistration => ({
  id,
  registeredAt,
  free,
  payer: { firstName: id, lastName: "Man", email },
});
const clientWith = (registrations: HelloAssoRegistration[]): HelloAssoClient => ({
  listMembershipPayments: async () => [],
  listEventPayments: async () => [],
  listEventRegistrations: async () => registrations,
});
function recorder() {
  const sent: Mail[] = [];
  const mailer: Mailer = { async send(m) { sent.push(m); } };
  return { sent, mailer };
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [waitListEntries, tournamentParticipations, payments, sundayTournaments, memberships, people, fields, seasons]) {
    await db.delete(table);
  }
  await db.insert(seasons).values([
    { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(sundayTournaments).values([
    { id: "old", seasonId: "2025-26", month: "2026-06", date: "2026-06-07", registrationFormSlug: "old-1" },
    { id: "t1", seasonId: "2026-27", month: "2026-09", date: "2026-09-06", registrationFormSlug: "t1-1", paymentFormSlug: "t1-2" },
    { id: "t2", seasonId: "2026-27", month: "2026-10", date: "2026-10-04", registrationFormSlug: "t2-1", paymentFormSlug: "t2-2" },
  ]);
});

async function man(id: string, gender: "man" | "woman" | "non_binary_man" | "non_binary_woman" | null = "man") {
  await db.insert(people).values({ id, firstName: id, surname: "Man", email: `${id}@example.org`, gender });
}
async function wait(tournamentId: string, personId: string, registeredAt: string, status: "waiting" | "invited" | "removed" = "waiting") {
  await db.insert(waitListEntries).values({ id: `${tournamentId}-${personId}`, tournamentId, personId, registeredAt, status });
}
async function played(personId: string, tournamentId: string) {
  await db.insert(tournamentParticipations).values({ id: `${tournamentId}-${personId}-p`, tournamentId, personId });
}
const proposed = async (tournamentId: string) => (await getWaitList(env.DB, tournamentId))!.waiting.map((e) => e.personId);

describe("the order of proposals", () => {
  it("puts men not picked last time first, then fewest tournaments, then earliest registration", () => {
    const e = (id: string, carriedOver: boolean, sundays: number, registeredAt: string) => ({ id, carriedOver, sundays, registeredAt });
    const ordered = orderWaitList([
      e("late", false, 0, "2026-09-03"),
      e("many", false, 3, "2026-09-01"),
      e("early", false, 0, "2026-09-02"),
      e("carried-many", true, 5, "2026-09-09"),
      e("carried-few", true, 1, "2026-09-09"),
    ]);
    expect(ordered.map((x) => x.id)).toEqual(["carried-few", "carried-many", "early", "late", "many"]);
  });

  it("reads the previous Wait List, this Season's counts and the registration time from the database", async () => {
    for (const id of ["a", "b", "c", "d", "e"]) await man(id);
    // previous Sunday Tournament: a was not picked, b was invited
    await wait("t1", "a", "2026-08-30T10:00:00Z");
    await wait("t1", "b", "2026-08-30T11:00:00Z", "invited");
    // this one
    await wait("t2", "a", "2026-09-20T10:00:00Z");
    await wait("t2", "b", "2026-09-20T09:00:00Z");
    await wait("t2", "c", "2026-09-21T10:00:00Z");
    await wait("t2", "d", "2026-09-19T10:00:00Z");
    await wait("t2", "e", "2026-09-18T10:00:00Z");
    await played("d", "t1");
    await played("e", "t1");
    await played("e", "t2");
    await played("d", "old");
    expect(await proposed("t2")).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("counts the previous Season for the first Sunday Tournament of a Season", async () => {
    for (const id of ["a", "b"]) await man(id);
    await wait("t1", "a", "2026-08-01T00:00:00Z");
    await wait("t1", "b", "2026-08-02T00:00:00Z");
    await played("a", "old");
    expect(await proposed("t1")).toEqual(["b", "a"]);
  });

  it("leaves out men already invited or removed", async () => {
    for (const id of ["a", "b", "c"]) await man(id);
    await wait("t2", "a", "2026-09-01T00:00:00Z", "invited");
    await wait("t2", "b", "2026-09-02T00:00:00Z", "removed");
    await wait("t2", "c", "2026-09-03T00:00:00Z");
    expect(await proposed("t2")).toEqual(["c"]);
    expect((await getWaitList(env.DB, "t2"))!.invited.map((e) => e.personId)).toEqual(["a"]);
  });
});

describe("the import of form 1", () => {
  it("puts the men who registered for free on the Wait List, once", async () => {
    const client = clientWith([reg("amir", "amir@example.org", "2026-09-20T10:00:00Z"), reg("paid", "paid@example.org", "2026-09-20T10:00:00Z", false)]);
    expect(await importWaitList(env.DB, client, "t2")).toEqual({ waiting: 1, known: 0, women: 0, ambiguous: 0 });
    expect(await importWaitList(env.DB, client, "t2")).toEqual({ waiting: 0, known: 1, women: 0, ambiguous: 0 });
    const list = await getWaitList(env.DB, "t2");
    expect(list!.waiting.map((e) => [e.email, e.registeredAt])).toEqual([["amir@example.org", "2026-09-20T10:00:00Z"]]);
  });

  it("follows the men rule for an Adherent non-binary man and the women rule for a non-binary woman", async () => {
    await man("nbm", "non_binary_man");
    await man("nbw", "non_binary_woman");
    await man("woman", "woman");
    await man("unknown", null);
    await db.insert(memberships).values(["nbm", "nbw", "woman", "unknown"].map((p) => ({ id: `m-${p}`, personId: p, seasonId: "2026-27" })));
    const client = clientWith(["nbm", "nbw", "woman", "unknown"].map((p) => reg(p, `${p}@example.org`, "2026-09-20T10:00:00Z")));
    expect(await importWaitList(env.DB, client, "t2")).toEqual({ waiting: 2, known: 0, women: 2, ambiguous: 0 });
    expect((await proposed("t2")).sort()).toEqual(["nbm", "unknown"]);
  });

  it("needs a form and a tournament", async () => {
    await db.update(sundayTournaments).set({ registrationFormSlug: null }).where(eq(sundayTournaments.id, "t2"));
    expect(await importWaitList(env.DB, clientWith([]), "t2")).toEqual({ error: "formSlug" });
    expect(await importWaitList(env.DB, clientWith([]), "nope")).toEqual({ error: "tournament" });
  });
});

describe("invitations", () => {
  it("emails the link to form 2 in French to each invited man, and only once", async () => {
    await man("a");
    await man("b");
    await wait("t2", "a", "2026-09-01T00:00:00Z");
    await wait("t2", "b", "2026-09-02T00:00:00Z");
    const { sent, mailer } = recorder();
    const link = "https://www.helloasso.com/associations/asso/evenements/t2-2";
    expect(await inviteFromWaitList(env.DB, mailer, "t2", ["t2-a"], link)).toEqual({ invited: 1, noEmail: 0 });
    expect(await inviteFromWaitList(env.DB, mailer, "t2", ["t2-a"], link)).toEqual({ invited: 0, noEmail: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("a@example.org");
    expect(sent[0].text).toContain(link);
    expect(sent[0].text).toContain("Bonjour");
    expect(sent[0].subject).toContain("4 oct. 2026");
    expect(await proposed("t2")).toEqual(["b"]);
  });

  it("lets an Admin remove a man who does not pay and invite another by hand", async () => {
    await man("a");
    await man("b");
    await wait("t2", "a", "2026-09-01T00:00:00Z", "invited");
    await wait("t2", "b", "2026-09-02T00:00:00Z");
    expect(await removeFromWaitList(env.DB, "t2-a")).toEqual({});
    expect(await removeFromWaitList(env.DB, "nope")).toEqual({ error: "entry" });
    const { sent, mailer } = recorder();
    expect(await inviteFromWaitList(env.DB, mailer, "t2", ["t2-b"], "https://x.test/f")).toEqual({ invited: 1, noEmail: 0 });
    expect(sent.map((m) => m.to)).toEqual(["b@example.org"]);
    expect((await getWaitList(env.DB, "t2"))!.invited.map((e) => e.personId)).toEqual(["b"]);
  });

  it("refuses without a tournament or a form 2", async () => {
    const { mailer } = recorder();
    expect(await inviteFromWaitList(env.DB, mailer, "nope", [], "x")).toEqual({ error: "tournament" });
    await db.update(sundayTournaments).set({ paymentFormSlug: null }).where(eq(sundayTournaments.id, "t2"));
    expect(await inviteFromWaitList(env.DB, mailer, "t2", [], "x")).toEqual({ error: "formSlug" });
  });
});

describe("who sees it", () => {
  it("sends anybody who is not signed in to the sign-in page", async () => {
    try {
      await tournamentLoader({ request: new Request("https://example.test/admin/tournaments/t2"), params: { id: "t2" }, context: {} } as never);
      expect.unreachable();
    } catch (e) {
      expect((e as Response).headers.get("location")).toBe("/sign-in");
    }
  });
});

describe("invitationMail", () => {
  it("writes the Tournament date in French", () => {
    const mail = invitationMail("2026-11-29", "https://example.org/pay");
    expect(mail.subject).toContain("29 nov. 2026");
    expect(mail.text).not.toContain("2026-11-29");
  });
});
