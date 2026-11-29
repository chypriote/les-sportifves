import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { drizzle } from "drizzle-orm/d1";
import { adminNotes, people } from "./db/schema";

export type NoteError = "noteBody" | "noteForbidden";

// The author keeps the note; when they are no longer an Admin, any Admin may change it.
async function mayChange(d1: D1Database, actorId: string, note: { authorId: string }) {
  if (note.authorId === actorId) return true;
  const [author] = await drizzle(d1).select({ isAdmin: people.isAdmin }).from(people).where(eq(people.id, note.authorId));
  return !author?.isAdmin;
}

export async function listNotes(d1: D1Database, actorId: string, personId: string) {
  const author = alias(people, "author");
  const rows = await drizzle(d1)
    .select({
      id: adminNotes.id,
      body: adminNotes.body,
      createdAt: adminNotes.createdAt,
      authorId: adminNotes.authorId,
      authorName: author.firstName,
      authorSurname: author.surname,
      authorIsAdmin: author.isAdmin,
    })
    .from(adminNotes)
    .innerJoin(author, eq(author.id, adminNotes.authorId))
    .where(eq(adminNotes.personId, personId))
    .orderBy(desc(adminNotes.createdAt));
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: r.createdAt,
    authorName: `${r.authorName} ${r.authorSurname}`,
    canEdit: r.authorId === actorId || !r.authorIsAdmin,
  }));
}

export async function addNote(d1: D1Database, actorId: string, personId: string, body: string): Promise<{ error?: NoteError }> {
  if (!body.trim()) return { error: "noteBody" };
  await drizzle(d1)
    .insert(adminNotes)
    .values({ id: crypto.randomUUID(), personId, authorId: actorId, body: body.trim(), createdAt: new Date().toISOString() });
  return {};
}

async function find(d1: D1Database, id: string) {
  const [note] = await drizzle(d1).select().from(adminNotes).where(eq(adminNotes.id, id));
  return note;
}

export async function editNote(d1: D1Database, actorId: string, id: string, body: string): Promise<{ error?: NoteError }> {
  const note = await find(d1, id);
  if (!note) throw new Response(null, { status: 404 });
  if (!(await mayChange(d1, actorId, note))) return { error: "noteForbidden" };
  if (!body.trim()) return { error: "noteBody" };
  await drizzle(d1).update(adminNotes).set({ body: body.trim() }).where(eq(adminNotes.id, id));
  return {};
}

export async function deleteNote(d1: D1Database, actorId: string, id: string): Promise<{ error?: NoteError }> {
  const note = await find(d1, id);
  if (!note) throw new Response(null, { status: 404 });
  if (!(await mayChange(d1, actorId, note))) return { error: "noteForbidden" };
  await drizzle(d1).delete(adminNotes).where(eq(adminNotes.id, id));
  return {};
}
