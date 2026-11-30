import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { adminNotes, memberships, people, seasons } from "../app/db/schema";
import { addNote, deleteNote, editNote, listNotes } from "../app/notes.server";
import { loader, action } from "../app/routes/admin-person";
import { db, resetDb, addCurrentSeason, addPerson, addMembership, cookieFor, formData, callLoader } from "./harness";

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason({ id: "s1", name: "2026-27" });
  await addPerson({ id: "ada", firstName: "Ada", surname: "L", isAdmin: true });
  await addPerson({ id: "bob", firstName: "Bob", surname: "B", isAdmin: true });
  await addPerson({ id: "guest", firstName: "Gus", surname: "G", email: null });
  await addPerson({ id: "member", firstName: "Mia", surname: "M", email: "mia@example.org" });
  await addMembership("member", "s1");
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
    await addCurrentSeason({ id: "s2", name: "2027-28", startDate: "2027-09-01", endDate: "2028-06-30" });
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
  const body = formData;
  const call = (kind: "loader" | "action", cookie: string, form?: FormData) =>
    callLoader({ loader, action }[kind], { path: "/admin/people/member", cookie, params: { id: "member" } }, form);

  it("are seen and written by Admins only", async () => {
    await addNote(env.DB, "ada", "member", "secret");
    for (const email of ["mia@example.org", "nobody@example.org"]) {
      const cookie = await cookieFor(email);
      expect(((await call("loader", cookie)) as Response).status).toBe(403);
      expect(((await call("action", cookie, body({ intent: "addNote", body: "x" }))) as Response).status).toBe(403);
    }
    expect(((await call("loader", "")) as Response).status).toBe(401);
    expect(await db.select().from(adminNotes)).toHaveLength(1);

    const cookie = await cookieFor("bob@example.org");
    const page = (await call("loader", cookie)) as { notes: { body: string; canEdit: boolean }[] };
    expect(page.notes).toMatchObject([{ body: "secret", canEdit: false }]);
    await call("action", cookie, body({ intent: "addNote", body: "mine" }));
    expect((await db.select().from(adminNotes)).find((n) => n.body === "mine")?.authorId).toBe("bob");
  });
});
