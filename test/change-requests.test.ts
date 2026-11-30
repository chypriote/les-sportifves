import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { changeRequests, memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { filterChangeRequests, listAllChangeRequests, listOwnChangeRequests, markDone, sendChangeRequest } from "../app/change-requests.server";
import { action as adminAction, loader as adminLoader } from "../app/routes/admin-change-requests";
import { action as meAction, loader as meLoader } from "../app/routes/my-record";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const today = new Date().toISOString().slice(0, 10);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [changeRequests, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values({ id: "s1", name: "x", startDate: "2000-01-01", endDate: "2999-12-31", isCurrent: true });
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org", isAdmin: true },
    { id: "mia", firstName: "Mia", surname: "M", email: "mia@example.org" },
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
const run = async (fn: () => unknown) => {
  try {
    return await fn();
  } catch (e) {
    return e as Response;
  }
};
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const call = (fn: (a: never) => unknown, path: string, cookie: string, body?: FormData) =>
  run(() => fn({ request: new Request(`${ORIGIN}${path}`, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, body }), params: {}, context: {} } as never));

describe("Change Requests", () => {
  it("are sent as a message and start open", async () => {
    expect(await sendChangeRequest(env.DB, "mia", "  New phone 0600000000 ")).toEqual({});
    expect(await sendChangeRequest(env.DB, "mia", "  ")).toEqual({ error: "changeRequestBody" });
    const [r] = await listOwnChangeRequests(env.DB, "mia");
    expect(r).toMatchObject({ body: "New phone 0600000000", state: "open" });
    expect(r.createdAt.slice(0, 10)).toBe(today);
  });

  it("are marked done by an Admin", async () => {
    await sendChangeRequest(env.DB, "mia", "x");
    const [{ id }] = await listOwnChangeRequests(env.DB, "mia");
    await markDone(env.DB, id);
    expect((await listOwnChangeRequests(env.DB, "mia"))[0].state).toBe("done");
    expect((await db.select().from(changeRequests))[0].doneAt).toBeTruthy();
    expect(((await run(() => markDone(env.DB, "nope"))) as Response).status).toBe(404);
  });

  it("show an Adherent their own, never another person's", async () => {
    await sendChangeRequest(env.DB, "mia", "mine");
    await sendChangeRequest(env.DB, "leo", "leo's secret");
    expect((await listOwnChangeRequests(env.DB, "mia")).map((r) => r.body)).toEqual(["mine"]);
    const page = (await call(meLoader, "/me", await cookieFor("mia@example.org"))) as { changeRequests: { body: string }[] };
    expect(page.changeRequests.map((r) => r.body)).toEqual(["mine"]);
  });

  it("are sent from the own record, always for the signed-in person", async () => {
    const cookie = await cookieFor("mia@example.org");
    await call(meAction, "/me", cookie, form({ body: "hello", personId: "leo" }));
    const [r] = await db.select().from(changeRequests);
    expect(r.personId).toBe("mia");
    expect(((await call(meAction, "/me", ""))as Response).status).toBe(302);
  });

  it("are all seen and marked done by Admins only", async () => {
    await sendChangeRequest(env.DB, "mia", "a");
    await sendChangeRequest(env.DB, "leo", "b");
    const { id } = (await listAllChangeRequests(env.DB))[0];
    for (const email of ["mia@example.org", "nobody@example.org"]) {
      const cookie = await cookieFor(email);
      expect(((await call(adminLoader, "/admin/change-requests", cookie)) as Response).status).toBe(403);
      expect(((await call(adminAction, "/admin/change-requests", cookie, form({ intent: "done", id }))) as Response).status).toBe(403);
    }
    expect((await db.select().from(changeRequests)).every((r) => r.state === "open")).toBe(true);
    const cookie = await cookieFor("ada@example.org");
    const page = (await call(adminLoader, "/admin/change-requests", cookie)) as { requests: { body: string }[] };
    expect(page.requests.map((r) => r.body).sort()).toEqual(["a", "b"]);
    await call(adminAction, "/admin/change-requests", cookie, form({ intent: "done", id }));
    expect((await db.select().from(changeRequests)).filter((r) => r.state === "done")).toHaveLength(1);
  });

  it("are filtered: done ones hidden by default, search by name or request text", async () => {
    await sendChangeRequest(env.DB, "mia", "New phone");
    await sendChangeRequest(env.DB, "leo", "Nouvelle adresse à Paris");
    const all = await listAllChangeRequests(env.DB);
    await markDone(env.DB, all.find((r) => r.personId === "leo")!.id);
    const rows = await listAllChangeRequests(env.DB);
    expect(filterChangeRequests(rows, "", false).map((r) => r.personId)).toEqual(["mia"]);
    expect(filterChangeRequests(rows, "", true)).toHaveLength(2);
    expect(filterChangeRequests(rows, "leo", true).map((r) => r.personId)).toEqual(["leo"]);
    expect(filterChangeRequests(rows, "leo", false)).toEqual([]);
    expect(filterChangeRequests(rows, "PHONE", false).map((r) => r.personId)).toEqual(["mia"]);
    expect(filterChangeRequests(rows, "adresse a paris", true).map((r) => r.personId)).toEqual(["leo"]);
    expect(rows.find((r) => r.personId === "leo")!.doneAt).toBeTruthy();
  });

  it("show the Admin the open count and honour the done and search parameters", async () => {
    await sendChangeRequest(env.DB, "mia", "a");
    await sendChangeRequest(env.DB, "leo", "b");
    await markDone(env.DB, (await listAllChangeRequests(env.DB))[0].id);
    const cookie = await cookieFor("ada@example.org");
    const hidden = (await call(adminLoader, "/admin/change-requests", cookie)) as { requests: unknown[]; openCount: number };
    expect([hidden.requests.length, hidden.openCount]).toEqual([1, 1]);
    const shown = (await call(adminLoader, "/admin/change-requests?done=1", cookie)) as { requests: unknown[] };
    expect(shown.requests).toHaveLength(2);
  });
});
