import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { addManualPayment } from "../app/payments.server";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import {
  changeRequests,
  licences,
  medicalCertificates,
  memberships,
  payments,
  people,
  seasons,
  session,
  teamPlayers,
  teams,
  user,
  verification,
} from "../app/db/schema";
import { loader } from "../app/routes/my-record";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [changeRequests, licences, medicalCertificates, payments, teamPlayers, teams, memberships, people, seasons, session, verification, user])
    await db.delete(table);
  await db.insert(seasons).values({ id: "s1", name: "2026-27", startDate: "2000-01-01", endDate: "2999-12-31", isCurrent: true });
  await db.insert(people).values([
    { id: "mia", firstName: "Mia", surname: "M", email: "mia@example.org", photoKey: "photos/mia" },
    { id: "leo", firstName: "Leo", surname: "N", email: "leo@example.org" },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "mia", seasonId: "s1" },
    { id: "m2", personId: "leo", seasonId: "s1" },
  ]);
});

async function cookieFor(email: string) {
  const mailbox: string[] = [];
  const auth = createAuth(env, ORIGIN, {
    async send(m) {
      mailbox.push(m.text);
    },
  });
  await auth.api.signInMagicLink({
    headers: new Headers({ origin: ORIGIN }),
    body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
  });
  const res = await auth.handler(new Request(mailbox[0].match(/https?:\/\/\S+/)![0], { headers: { origin: ORIGIN } }));
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function load(email: string) {
  const request = new Request(`${ORIGIN}/me`, { headers: { cookie: await cookieFor(email) } });
  return (await loader({ request, params: {}, context: {} } as never)) as Awaited<ReturnType<typeof loader>>;
}

describe("/me loader", () => {
  it("returns only the signed-in person's own data", async () => {
    await db.insert(teams).values({ id: "t1", seasonId: "s1", name: "Les Rouges", format: "five", captainId: "leo" });
    await db.insert(teamPlayers).values([
      { teamId: "t1", personId: "mia" },
      { teamId: "t1", personId: "leo" },
    ]);
    await db.insert(licences).values({ number: "L-LEO", personId: "leo", firstName: "Leo", surname: "N", state: "active", validFrom: "2000-01-01", validUntil: "2999-12-31" });
    await db.insert(changeRequests).values({ id: "c1", personId: "leo", body: "Leo's request", createdAt: "2026-01-01T00:00:00Z" });
    const data = await load("mia@example.org");
    expect(data.person.id).toBe("mia");
    expect(data.teams).toMatchObject([{ name: "Les Rouges", isCaptain: false }]);
    expect(data.documents.licence).toBeNull();
    expect(data.changeRequests).toEqual([]);
    const text = JSON.stringify(data);
    for (const other of ["Leo", "L-LEO", "leo@example.org"]) expect(text).not.toContain(other);
  });

  it("gives each document its status", async () => {
    const none = await load("mia@example.org");
    expect(none.documents).toEqual({ photo: "present", certificate: null, licence: null });

    await db.insert(medicalCertificates).values({ id: "c1", personId: "mia", seasonId: "s1", validUntil: "2001-01-01", r2Key: "k" });
    await db.insert(licences).values({ number: "L-1", personId: "mia", firstName: "Mia", surname: "M", state: "active", validFrom: "2000-01-01", validUntil: "2999-12-31" });
    const expired = await load("mia@example.org");
    expect(expired.documents.certificate).toMatchObject({ status: "expired", validUntil: "2001-01-01" });
    expect(expired.documents.licence).toEqual({ number: "L-1", status: "valid" });

    await db.update(medicalCertificates).set({ validUntil: "2999-12-31" });
    await db.update(licences).set({ state: "expired" });
    const later = await load("mia@example.org");
    expect(later.documents.certificate?.status).toBe("valid");
    expect(later.documents.licence?.status).toBe("notValid");

    const noPhoto = await load("leo@example.org");
    expect(noPhoto.documents.photo).toBe("missing");
  });

  it("lists change requests only once the person has sent one, and the Membership Fee amount", async () => {
    expect((await load("mia@example.org")).changeRequests).toEqual([]);
    await db.insert(changeRequests).values({ id: "c1", personId: "mia", body: "New phone", createdAt: "2026-01-01T00:00:00Z" });
    await db.insert(payments).values({ id: "p1", helloassoId: "h1", seasonId: "s1", personId: "mia", amountCents: 6000, paidAt: "2026-09-01", payerEmail: "mia@example.org", payerFirstName: "Mia", payerSurname: "M" });
    const data = await load("mia@example.org");
    expect(data.changeRequests).toMatchObject([{ body: "New phone", state: "open" }]);
    expect(data.feeCents).toBe(6000);
  });

  it("keeps a manual Payment out of the Membership Fee amount", async () => {
    await db.insert(payments).values({ id: "p1", helloassoId: "h1", seasonId: "s1", personId: "mia", amountCents: 6000, paidAt: "2026-09-01", payerEmail: "mia@example.org", payerFirstName: "Mia", payerSurname: "M" });
    expect(await addManualPayment(env.DB, { personId: "mia", seasonId: "s1", paidAt: "2026-10-01", amountCents: -2000, type: "Remboursement" })).toEqual({});
    expect((await load("mia@example.org")).feeCents).toBe(6000);
  });
});
