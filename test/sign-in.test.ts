import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth, MAGIC_LINK_MINUTES } from "../app/auth.server";
import { memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { seedSql } from "../app/db/seed";
import { fr } from "../app/i18n/fr";
import type { Mail } from "../app/mail.server";
import { viewFor } from "../app/views.server";

const ORIGIN = "https://example.test";
const TODAY = "2026-11-29";
const db = drizzle(env.DB);

let sent: Mail[];
const auth = () =>
  createAuth(env, ORIGIN, {
    async send(mail) {
      sent.push(mail);
    },
  });

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [memberships, people, seasons, session, verification, user]) {
    await db.delete(table);
  }
  await db
    .insert(seasons)
    .values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(seasons).values({ id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  sent = [];
});

async function addPerson(id: string, email: string | null, opts: { admin?: boolean } = {}) {
  await db.insert(people).values({ id, firstName: id, surname: "Test", email, isAdmin: opts.admin ?? false });
}

async function requestLink(email: string): Promise<string> {
  await auth().api.signInMagicLink({
    headers: new Headers({ origin: ORIGIN }),
    body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
  });
  return sent.at(-1)!.text.match(/https?:\/\/\S+/)![0];
}

function open(url: string) {
  return auth().handler(new Request(url, { headers: { origin: ORIGIN } }));
}

async function signIn(email: string) {
  const res = await open(await requestLink(email));
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const s = await auth().api.getSession({ headers: new Headers({ cookie }) });
  return { res, session: s };
}

describe("views after sign-in", () => {
  it("gives the Adherent view to a person with a Membership in the current Season", async () => {
    await addPerson("ada", "ada@example.org");
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27" });
    const { session: s } = await signIn("ada@example.org");
    expect(await viewFor(env.DB, s!.user.email, TODAY)).toBe("adherent");
  });

  it("gives the Admin view to an Admin with no Membership", async () => {
    await addPerson("root", "root@example.org", { admin: true });
    const { session: s } = await signIn("root@example.org");
    expect(await viewFor(env.DB, s!.user.email, TODAY)).toBe("admin");
  });

  it("gives the Visitor view to any other email, known or not", async () => {
    await addPerson("old", "old@example.org");
    await db.insert(memberships).values({ id: "m0", personId: "old", seasonId: "2025-26" });
    for (const email of ["old@example.org", "nobody@example.org"]) {
      const { session: s } = await signIn(email);
      expect(s).not.toBeNull();
      expect(await viewFor(env.DB, s!.user.email, TODAY)).toBe("visitor");
    }
  });

  it("gives the Visitor view once the Membership has ended", async () => {
    await addPerson("ada", "ada@example.org");
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27", endDate: "2026-11-29" });
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-28")).toBe("adherent");
    expect(await viewFor(env.DB, "ada@example.org", "2026-11-29")).toBe("visitor");
  });

  it("matches the email whatever its case", async () => {
    await addPerson("ada", "Ada@Example.org");
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27" });
    const { session: s } = await signIn("ADA@example.org");
    expect(await viewFor(env.DB, s!.user.email, TODAY)).toBe("adherent");
  });
});

describe("the magic link", () => {
  it("is sent in French and says it lasts 15 minutes", async () => {
    await requestLink("ada@example.org");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("ada@example.org");
    expect(sent[0].subject).toBe(fr["mail.signIn.subject"]);
    expect(sent[0].text).toContain("valable 15 minutes");
    expect(MAGIC_LINK_MINUTES).toBe(15);
  });

  it("works once only", async () => {
    const url = await requestLink("ada@example.org");
    const first = await open(url);
    expect(first.headers.get("location")).toBe(`${ORIGIN}/`);
    expect(first.headers.getSetCookie()).toHaveLength(1);
    const second = await open(url);
    expect(second.headers.get("location")).toContain("/sign-in?error=INVALID_TOKEN");
    expect(second.headers.getSetCookie()).toHaveLength(0);
  });

  it("does not work after 15 minutes", async () => {
    const url = await requestLink("ada@example.org");
    const [row] = await db.select().from(verification);
    const elapsed = row.expiresAt.getTime() - Date.now();
    expect(elapsed).toBeGreaterThan(14 * 60_000);
    expect(elapsed).toBeLessThanOrEqual(15 * 60_000);
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    const res = await open(url);
    expect(res.headers.get("location")).toContain("/sign-in?error=");
    expect(res.headers.getSetCookie()).toHaveLength(0);
  });
});

describe("the sign-in", () => {
  it("sets one cookie, which lasts about a year and renews while it is used", async () => {
    const { res } = await signIn("ada@example.org");
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    const maxAge = Number(cookies[0].match(/Max-Age=(\d+)/i)![1]);
    expect(maxAge).toBeGreaterThan(365 * 24 * 3600);
    expect(maxAge).toBeLessThanOrEqual(400 * 24 * 3600);
  });

  it("ends at sign-out", async () => {
    const { res } = await signIn("ada@example.org");
    const headers = new Headers({ cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
    await auth().api.signOut({ headers });
    expect(await auth().api.getSession({ headers })).toBeNull();
  });
});

describe("one email, one person", () => {
  it("refuses a second person with the same email, whatever its case", async () => {
    await addPerson("a", "same@example.org");
    await expect(addPerson("b", "SAME@example.org")).rejects.toThrow();
  });

  it("allows several people with no email", async () => {
    await addPerson("a", null);
    await addPerson("b", null);
  });
});

describe("seed", () => {
  it("makes the current Season and a first Admin, and can run twice", async () => {
    await db.delete(seasons);
    for (let i = 0; i < 2; i++) await env.DB.exec(seedSql("Boss@Example.org", new Date("2026-11-29")).replaceAll("\n", " "));
    const all = await db.select().from(seasons);
    expect(all).toEqual([
      { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true, isDraft: false, helloassoFormSlug: null },
    ]);
    expect(await viewFor(env.DB, "boss@example.org", TODAY)).toBe("admin");
  });

  it("names the Season after the year it started in", async () => {
    const { currentSeasonFor } = await import("../app/db/seed");
    expect(currentSeasonFor(new Date("2027-03-01")).name).toBe("2026-27");
    expect(currentSeasonFor(new Date("2027-09-01")).name).toBe("2027-28");
  });
});
