// The rule "a Membership Fee Payment sets the Membership". No other module writes a Membership from a Payment.
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, payments, seasonPrices } from "./db/schema";
import type { PlayerLevel, Regularity } from "./memberships";
import { addMembership } from "./people.server";

export type Formats = { fiveASide: boolean; sevenASide: boolean };

type PaidFee = {
  seasonId: string;
  priceName: string | null;
  teamPreference: string | null;
  playerLevel: PlayerLevel | null;
  regularity: Regularity | null;
};

// The Formats that a price gives; none for no price name or a price with no tick.
async function formatsOfPrice(d1: D1Database, seasonId: string, priceName: string | null): Promise<Formats> {
  const none = { fiveASide: false, sevenASide: false };
  if (!priceName) return none;
  const [price] = await drizzle(d1)
    .select({ fiveASide: seasonPrices.fiveASide, sevenASide: seasonPrices.sevenASide })
    .from(seasonPrices)
    .where(and(eq(seasonPrices.seasonId, seasonId), eq(seasonPrices.name, priceName)));
  return price ?? none;
}

// The person who paid gets a Membership for the Season, with the Formats of the price and the answers of the form.
// A Membership that the person already has for the Season stays unchanged.
export async function giveMembership(d1: D1Database, personId: string, fee: PaidFee) {
  await addMembership(d1, {
    personId,
    seasonId: fee.seasonId,
    teamPreference: fee.teamPreference,
    playerLevel: fee.playerLevel,
    regularity: fee.regularity,
    ...(await formatsOfPrice(d1, fee.seasonId, fee.priceName)),
  });
}

// The ticks are the source: each Membership of the Season takes the Formats of the price paid.
export async function applyPriceFormats(d1: D1Database, seasonId: string, priceName: string, formats: Formats) {
  const db = drizzle(d1);
  const paid = db
    .select({ personId: payments.personId })
    .from(payments)
    .where(and(eq(payments.seasonId, seasonId), eq(payments.priceName, priceName), isNotNull(payments.personId)));
  await db
    .update(memberships)
    .set(formats)
    .where(and(eq(memberships.seasonId, seasonId), inArray(memberships.personId, paid)));
}
