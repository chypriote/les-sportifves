import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { changeRequests, people } from "./db/schema";

export type ChangeRequestError = "changeRequestBody";

export async function sendChangeRequest(d1: D1Database, personId: string, body: string): Promise<{ error?: ChangeRequestError }> {
  if (!body.trim()) return { error: "changeRequestBody" };
  await drizzle(d1)
    .insert(changeRequests)
    .values({ id: crypto.randomUUID(), personId, body: body.trim(), createdAt: new Date().toISOString() });
  return {};
}

export async function listOwnChangeRequests(d1: D1Database, personId: string) {
  return drizzle(d1)
    .select({ id: changeRequests.id, body: changeRequests.body, state: changeRequests.state, createdAt: changeRequests.createdAt })
    .from(changeRequests)
    .where(eq(changeRequests.personId, personId))
    .orderBy(desc(changeRequests.createdAt));
}

export async function listAllChangeRequests(d1: D1Database) {
  return drizzle(d1)
    .select({
      id: changeRequests.id,
      body: changeRequests.body,
      state: changeRequests.state,
      createdAt: changeRequests.createdAt,
      personId: changeRequests.personId,
      firstName: people.firstName,
      surname: people.surname,
    })
    .from(changeRequests)
    .innerJoin(people, eq(people.id, changeRequests.personId))
    .orderBy(desc(changeRequests.createdAt));
}

export async function markDone(d1: D1Database, id: string) {
  const [row] = await drizzle(d1)
    .update(changeRequests)
    .set({ state: "done", doneAt: new Date().toISOString() })
    .where(eq(changeRequests.id, id))
    .returning({ id: changeRequests.id });
  if (!row) throw new Response(null, { status: 404 });
}
