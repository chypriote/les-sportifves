import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { changeRequests } from "../app/db/schema";
import { filterChangeRequests, listAllChangeRequests, listOwnChangeRequests, markDone, sendChangeRequest } from "../app/change-requests.server";
import { action as adminAction, loader as adminLoader } from "../app/routes/admin-change-requests";
import { action as meAction, loader as meLoader } from "../app/routes/my-record";
import { db, resetDb, addCurrentSeason, addPerson, addMembership, cookieFor, formData, callLoader } from "./harness";

const today = new Date().toISOString().slice(0, 10);

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason({ id: "s1", name: "x", startDate: "2000-01-01", endDate: "2999-12-31" });
  await addPerson({ id: "ada", firstName: "Ada", surname: "L", isAdmin: true });
  await addPerson({ id: "mia", firstName: "Mia", surname: "M" });
  await addPerson({ id: "leo", firstName: "Leo", surname: "N" });
  await addMembership("mia", "s1");
  await addMembership("leo", "s1");
});

const run = async (fn: () => unknown) => {
  try {
    return await fn();
  } catch (e) {
    return e as Response;
  }
};
const form = formData;
const call = (fn: unknown, path: string, cookie: string, body?: FormData) => callLoader(fn, { path, cookie }, body);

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
    expect(((await call(meAction, "/me", ""))as Response).status).toBe(401);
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
