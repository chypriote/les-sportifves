import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, people, seasons } from "./db/schema";
import { activeMembership } from "./memberships.server";
import { isCurrentSeason } from "./seasons.server";

export type View = "visitor" | "adherent" | "admin";

const forbidden = () => new Response(null, { status: 403 });

export function requireAdherentView(view: View | null) {
  if (view !== "adherent" && view !== "admin") throw forbidden();
}

export function requireAdminView(view: View | null) {
  if (view !== "admin") throw forbidden();
}

export async function viewFor(d1: D1Database, email: string, today: string): Promise<View> {
  return (await viewerByEmail(d1, email, today)).view;
}

export async function viewerByEmail(
  d1: D1Database,
  email: string,
  today: string,
): Promise<{ view: View; personId: string | null }> {
  const db = drizzle(d1);
  const [person] = await db
    .select({ id: people.id, isAdmin: people.isAdmin })
    .from(people)
    .where(sql`lower(${people.email}) = ${email.toLowerCase()}`);
  if (!person) return { view: "visitor", personId: null };
  if (person.isAdmin) return { view: "admin", personId: person.id };
  const [membership] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(
      and(
        eq(memberships.personId, person.id),
        isCurrentSeason,
        activeMembership(today),
      ),
    );
  return { view: membership ? "adherent" : "visitor", personId: person.id };
}
