import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, people, seasons } from "./db/schema";

export type View = "visitor" | "adherent" | "admin";

export async function viewFor(d1: D1Database, email: string, today: string): Promise<View> {
  const db = drizzle(d1);
  const [person] = await db
    .select({ id: people.id, isAdmin: people.isAdmin })
    .from(people)
    .where(sql`lower(${people.email}) = ${email.toLowerCase()}`);
  if (!person) return "visitor";
  if (person.isAdmin) return "admin";
  const [membership] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(
      and(
        eq(memberships.personId, person.id),
        eq(seasons.isCurrent, true),
        or(isNull(memberships.endDate), gt(memberships.endDate, today)),
      ),
    );
  return membership ? "adherent" : "visitor";
}
