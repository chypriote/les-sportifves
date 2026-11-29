import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { phoneLast4, shortNames } from "../app/adherents";
import { createAuth } from "../app/auth.server";
import { memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { loader as listLoader } from "../app/routes/adherents";
import { loader as recordLoader } from "../app/routes/my-record";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

describe("short form", () => {
  const names = (list: [string, string, string][]) =>
    shortNames(list.map(([id, firstName, surname]) => ({ id, firstName, surname })));

  it("is the first name and the surname initial", () => {
    expect(names([["a", "Ada", "Lovelace"]]).get("a")).toBe("Ada L.");
    expect(names([["a", "Ada", "L"]]).get("a")).toBe("Ada L");
  });

  it("adds letters when first name and initial collide, just enough to tell them apart", () => {
    const n = names([
      ["a", "Ada", "Lovelace"],
      ["b", "Ada", "Lamarr"],
      ["c", "Ada", "Byron"],
      ["d", "Bob", "Lovelace"],
    ]);
    expect(n.get("a")).toBe("Ada Lo.");
    expect(n.get("b")).toBe("Ada La.");
    expect(n.get("c")).toBe("Ada B.");
    expect(n.get("d")).toBe("Bob L.");
  });

  it("ignores case and goes on until the names differ", () => {
    const n = names([
      ["a", "Ada", "Martin"],
      ["b", "ada", "Martinez"],
    ]);
    expect(n.get("a")).toBe("Ada Martin");
    expect(n.get("b")).toBe("ada Martine.");
  });

  it("shows a whole surname that is the start of another", () => {
    const n = names([
      ["a", "Ada", "Dup"],
      ["b", "Ada", "Dupont"],
    ]);
    expect(n.get("a")).toBe("Ada Dup");
    expect(n.get("b")).toBe("Ada Dupo.");
  });

  it("keeps the last 4 digits of the phone number", () => {
    expect(phoneLast4("06 12 34 56 78")).toBe("5678");
    expect(phoneLast4("+33 6.12.34.56.78")).toBe("5678");
    expect(phoneLast4("123")).toBe("123");
    expect(phoneLast4(null)).toBeNull();
    expect(phoneLast4("n/a")).toBeNull();
  });
});

describe("Adherent pages", () => {
  const mailbox: string[] = [];
  async function cookieFor(email: string | null) {
    if (!email) return "";
    const auth = createAuth(env, ORIGIN, {
      async send(m) {
        mailbox.push(m.text);
      },
    });
    await auth.api.signInMagicLink({
      headers: new Headers({ origin: ORIGIN }),
      body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
    });
    const url = mailbox.at(-1)!.match(/https?:\/\/\S+/)![0];
    const res = await auth.handler(new Request(url, { headers: { origin: ORIGIN } }));
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const call = async (loader: unknown, path: string, cookie: string) => {
    const request = new Request(ORIGIN + path, { headers: cookie ? { cookie } : {} });
    try {
      return await (loader as (a: never) => unknown)({ request, params: {}, context: {} } as never);
    } catch (e) {
      return e as Response;
    }
  };

  beforeEach(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    for (const table of [memberships, people, seasons, session, verification, user]) await db.delete(table);
    await db.insert(seasons).values([
      { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
      { id: "2025-26", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" },
    ]);
    await db.insert(people).values([
      { id: "ada", firstName: "Ada", surname: "Lovelace", email: "ada@example.org", phone: "06 11 22 33 44", gender: "woman", birthDate: "1990-12-10", payerEmails: ["mum@example.org"] },
      { id: "ada2", firstName: "Ada", surname: "Lamarr", email: "ada2@example.org", phone: "07 99 88 77 66" },
      { id: "old", firstName: "Old", surname: "Timer", email: "old@example.org", phone: "0600000000" },
      { id: "gone", firstName: "Gone", surname: "Early", email: "gone@example.org", phone: "0611111111" },
      { id: "boss", firstName: "Boss", surname: "Bureau", email: "boss@example.org", isAdmin: true },
    ]);
    await db.insert(memberships).values([
      { id: "m1", personId: "ada", seasonId: "2026-27", teamPreference: "with Bob" },
      { id: "m2", personId: "ada2", seasonId: "2026-27" },
      { id: "m3", personId: "old", seasonId: "2025-26" },
      { id: "m4", personId: "gone", seasonId: "2026-27", endDate: "2020-01-01" },
    ]);
  });

  it("turn away a signed-out person (to sign-in) and a Visitor, on both pages", async () => {
    for (const [loader, path] of [
      [listLoader, "/adherents"],
      [recordLoader, "/me"],
    ] as const) {
      const out = (await call(loader, path, "")) as Response;
      expect(out.status).toBe(302);
      expect(out.headers.get("location")).toBe("/sign-in");
      for (const email of ["nobody@example.org", "old@example.org", "gone@example.org"]) {
        expect(((await call(loader, path, await cookieFor(email))) as Response).status).toBe(403);
      }
    }
    const en = (await call(listLoader, "/en/adherents", "")) as Response;
    expect(en.headers.get("location")).toBe("/en/sign-in");
  });

  it("gives an Adherent the short form of the current Season's Adherents, and nothing more", async () => {
    const data = (await call(listLoader, "/adherents", await cookieFor("ada@example.org"))) as { rows: unknown[] };
    expect(data.rows).toEqual([
      { id: "ada2", name: "Ada La.", phoneLast4: "7766", phone: null, teams: [] },
      { id: "ada", name: "Ada Lo.", phoneLast4: "3344", phone: null, teams: [] },
    ]);
    const json = JSON.stringify(data);
    for (const secret of ["Lovelace", "Lamarr", "06 11", "11 22 33", "ada@example.org", "1990", "mum@", "with Bob", "Timer", "Early", "Bureau"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("gives an Admin every field", async () => {
    const data = (await call(listLoader, "/adherents", await cookieFor("boss@example.org"))) as {
      full: boolean;
      rows: Record<string, unknown>[];
    };
    expect(data.full).toBe(true);
    expect(data.rows.map((r) => r.id).sort()).toEqual(["ada", "ada2"]);
    expect(data.rows.find((r) => r.id === "ada")).toMatchObject({
      firstName: "Ada",
      surname: "Lovelace",
      email: "ada@example.org",
      phone: "06 11 22 33 44",
      gender: "woman",
      birthDate: "1990-12-10",
      payerEmails: ["mum@example.org"],
      teamPreference: "with Bob",
    });
  });

  it("shows an Adherent every field of their own record only", async () => {
    const data = (await call(recordLoader, "/me", await cookieFor("ada@example.org"))) as {
      person: Record<string, unknown>;
      teamPreference: string | null;
    };
    expect(data.person).toMatchObject({
      id: "ada",
      firstName: "Ada",
      surname: "Lovelace",
      email: "ada@example.org",
      phone: "06 11 22 33 44",
      gender: "woman",
      birthDate: "1990-12-10",
      payerEmails: ["mum@example.org"],
    });
    expect(data.teamPreference).toBe("with Bob");
    expect(JSON.stringify(data)).not.toContain("Lamarr");
  });

  it("shows an Admin their own record, and offers no way to edit it", async () => {
    const data = (await call(recordLoader, "/me", await cookieFor("boss@example.org"))) as { person: { id: string } };
    expect(data.person.id).toBe("boss");
    // The own record only takes Change Requests (test/change-requests.test.ts); the list takes nothing.
    expect("action" in (await import("../app/routes/adherents"))).toBe(false);
  });
});
