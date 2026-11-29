import { gt, isNull, or } from "drizzle-orm";
import { memberships } from "./db/schema";

// A Membership counts until its end date; no end date means it never ends.
export const activeMembership = (today: string) => or(isNull(memberships.endDate), gt(memberships.endDate, today));
