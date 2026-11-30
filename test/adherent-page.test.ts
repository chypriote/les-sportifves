import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { loader } from "../app/routes/adherent";
import { addSection } from "../app/sections.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

describe("/adherent loader", () => {
  const mailbox: string[] = [];
  async function cookieFor(email: string) {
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
  const call = async (cookie: string) => {
    const request = new Request(`${ORIGIN}/adherent`, { headers: cookie ? { cookie } : {} });
    return (await (loader as (a: never) => unknown)({ request, params: {}, context: {} } as never)) as Response | { sections: unknown[]; admin: boolean };
  };

  beforeEach(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    for (const table of [memberships, people, seasons, session, verification, user]) await db.delete(table);
    await env.DB.prepare("DELETE FROM sections").run();
    await db.insert(seasons).values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
    await db.insert(people).values([
      { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org" },
      { id: "old", firstName: "Old", surname: "T", email: "old@example.org" },
      { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    ]);
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27" });
    await addSection(env.DB, "adherent", "text");
    await addSection(env.DB, "public", "text");
  });

  it("answers 401 to a signed-out person and 403 to a Visitor", async () => {
    for (const [cookie, status] of [["", 401], [await cookieFor("old@example.org"), 403]] as const) {
      const out = (await call(cookie).catch((e) => e)) as Response;
      expect(out.status).toBe(status);
    }
  });

  it("gives an Adherent the Sections of this page only, without the admin flag", async () => {
    const data = (await call(await cookieFor("ada@example.org"))) as { sections: unknown[]; admin: boolean };
    expect(data.sections).toHaveLength(1);
    expect(data.admin).toBe(false);
  });

  it("flags an Admin", async () => {
    expect(await call(await cookieFor("boss@example.org"))).toMatchObject({ admin: true });
  });
});
