import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { adminNotes, memberships, people, seasons, session, user, verification } from "../app/db/schema";
import { addNote, deleteNote, editNote, listNotes } from "../app/notes.server";
import { loader, action } from "../app/routes/admin-person";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [adminNotes, memberships, people, seasons, session, verification, user]) await db.delete(table);
  await db.insert(seasons).values({ id: "s1", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org", isAdmin: true },
    { id: "bob", firstName: "Bob", surname: "B", email: "bob@example.org", isAdmin: true },
    { id: "guest", firstName: "Gus", surname: "G", email: null },
    { id: "member", firstName: "Mia", surname: "M", email: "mia@example.org" },
  ]);
  await db.insert(memberships).values({ id: "m1", personId: "member", seasonId: "s1" });
});

const first = async (personId: string) => (await db.select().from(adminNotes)).find((n) => n.personId === personId)!;

describe("Admin Notes", () => {
  it("are one free text; the app sets the author and the date", async () => {
    expect(await addNote(env.DB, "ada", "member", "  Prefers Tuesdays ")).toEqual({});
    const n = await first("member");
    expect(n).toMatchObject({ authorId: "ada", body: "Prefers Tuesdays" });
    expect(Date.now() - Date.parse(n.createdAt)).toBeLessThan(10_000);
    expect(await addNote(env.DB, "ada", "member", "   ")).toEqual({ error: "noteBody" });
  });

  it("stay with the person across Seasons, for a former Adherent or a Tournament Guest", async () => {
    await addNote(env.DB, "ada", "guest", "Guest of the March tournament");
    await addNote(env.DB, "ada", "member", "Joined in 2026");
    await db.update(seasons).set({ isCurrent: false });
    await db.insert(seasons).values({ id: "s2", name: "2027-28", startDate: "2027-09-01", endDate: "2028-06-30", isCurrent: true });
    await db.delete(memberships);
    expect((await listNotes(env.DB, "bob", "guest")).map((n) => n.body)).toEqual(["Guest of the March tournament"]);
    expect((await listNotes(env.DB, "bob", "member")).map((n) => n.body)).toEqual(["Joined in 2026"]);
  });

  it("are edited and deleted by their author only, while the author is an Admin", async () => {
    await addNote(env.DB, "ada", "member", "one");
    const { id } = await first("member");
    expect(await editNote(env.DB, "bob", id, "hijack")).toEqual({ error: "noteForbidden" });
    expect(await deleteNote(env.DB, "bob", id)).toEqual({ error: "noteForbidden" });
    expect((await listNotes(env.DB, "bob", "member"))[0].canEdit).toBe(false);
    expect((await listNotes(env.DB, "ada", "member"))[0].canEdit).toBe(true);
    expect(await editNote(env.DB, "ada", id, "two")).toEqual({});
    expect((await first("member")).body).toBe("two");
    expect(await editNote(env.DB, "ada", id, " ")).toEqual({ error: "noteBody" });
    expect(await deleteNote(env.DB, "ada", id)).toEqual({});
    expect(await db.select().from(adminNotes)).toHaveLength(0);
  });

  it("can be edited and deleted by any Admin once the author is no longer an Admin", async () => {
    await addNote(env.DB, "ada", "member", "one");
    const { id } = await first("member");
    await db.update(people).set({ isAdmin: false });
    await db.update(people).set({ isAdmin: true }).where(eq(people.id, "bob"));
    expect((await listNotes(env.DB, "bob", "member"))[0].canEdit).toBe(true);
    expect(await editNote(env.DB, "bob", id, "fixed")).toEqual({});
    const { createdAt, authorId } = await first("member");
    expect(authorId).toBe("ada");
    expect(createdAt).toBeTruthy();
    expect(await deleteNote(env.DB, "bob", id)).toEqual({});
  });

  it("keep no edit history", async () => {
    await addNote(env.DB, "ada", "member", "one");
    const { id } = await first("member");
    await editNote(env.DB, "ada", id, "two");
    const rows = await db.select().from(adminNotes);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["authorId", "body", "createdAt", "id", "personId"]);
  });
});

describe("Admin Notes visibility", () => {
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
  const body = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  const call = (kind: "loader" | "action", cookie: string, form?: FormData) =>
    run(() =>
      ({ loader, action })[kind]({
        request: new Request(`${ORIGIN}/admin/people/member`, { method: form ? "POST" : "GET", headers: cookie ? { cookie } : {}, body: form }),
        params: { id: "member" },
        context: {},
      } as never),
    );

  it("are seen and written by Admins only", async () => {
    await addNote(env.DB, "ada", "member", "secret");
    for (const email of ["mia@example.org", "nobody@example.org"]) {
      const cookie = await cookieFor(email);
      expect(((await call("loader", cookie)) as Response).status).toBe(403);
      expect(((await call("action", cookie, body({ intent: "addNote", body: "x" }))) as Response).status).toBe(403);
    }
    expect(((await call("loader", "")) as Response).status).toBe(302);
    expect(await db.select().from(adminNotes)).toHaveLength(1);

    const cookie = await cookieFor("bob@example.org");
    const page = (await call("loader", cookie)) as { notes: { body: string; canEdit: boolean }[] };
    expect(page.notes).toMatchObject([{ body: "secret", canEdit: false }]);
    await call("action", cookie, body({ intent: "addNote", body: "mine" }));
    expect((await db.select().from(adminNotes)).find((n) => n.body === "mine")?.authorId).toBe("bob");
  });
});
