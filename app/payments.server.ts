import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { paymentsFromExport, type HelloAssoClient, type HelloAssoPayment, type HelloAssoPrices } from "./helloasso.server";
import { memberships, payments, people, seasonPrices, seasons, sundayTournaments } from "./db/schema";
import { applyPriceFormats, giveMembership } from "./membership-fee.server";
import { createPerson } from "./people.server";
import { parseEuros, proRataCents } from "./payments";
import { isDate, seasonExists } from "./seasons.server";

export type ImportResult = { created: number; pending: number; skipped: number };
export type PaymentError = "formSlug" | "season" | "payment" | "person" | "amount" | "date" | "alreadyLinked" | "tournament" | "type" | "imported" | "manual";

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

export async function setFormSlug(d1: D1Database, seasonId: string, slug: string): Promise<{ error?: PaymentError }> {
  const clean = slug.trim().toLowerCase();
  if (clean && !SLUG.test(clean)) return { error: "formSlug" };
  const db = drizzle(d1);
  if (!(await seasonExists(d1, seasonId))) return { error: "season" };
  await db.update(seasons).set({ helloassoFormSlug: clean || null }).where(eq(seasons.id, seasonId));
  return {};
}

export type PriceFormats = { name: string; fiveASide: boolean; sevenASide: boolean };

// The prices of a Season's membership form, by name, with the Formats that an Admin ticked.
export async function listPrices(d1: D1Database, seasonId: string): Promise<PriceFormats[]> {
  return drizzle(d1)
    .select({ name: seasonPrices.name, fiveASide: seasonPrices.fiveASide, sevenASide: seasonPrices.sevenASide })
    .from(seasonPrices)
    .where(eq(seasonPrices.seasonId, seasonId))
    .orderBy(asc(seasonPrices.name));
}

// A price the app did not know yet gets no Format; a known price keeps its ticks.
async function addPrices(d1: D1Database, seasonId: string, names: string[]) {
  for (const name of names) await drizzle(d1).insert(seasonPrices).values({ seasonId, name }).onConflictDoNothing();
}

// Reads the prices of the Season's form from HelloAsso.
export async function syncPrices(d1: D1Database, client: HelloAssoPrices, seasonId: string): Promise<{ error?: PaymentError }> {
  const [season] = await drizzle(d1).select().from(seasons).where(eq(seasons.id, seasonId));
  if (!season) return { error: "season" };
  if (!season.helloassoFormSlug) return { error: "formSlug" };
  await addPrices(d1, seasonId, await client.listMembershipPrices(season.helloassoFormSlug));
  return {};
}

export async function setPriceFormats(d1: D1Database, seasonId: string, prices: PriceFormats[]) {
  const db = drizzle(d1);
  for (const { name, fiveASide, sevenASide } of prices) {
    await db
      .insert(seasonPrices)
      .values({ seasonId, name, fiveASide, sevenASide })
      .onConflictDoUpdate({ target: [seasonPrices.seasonId, seasonPrices.name], set: { fiveASide, sevenASide } });
    await applyPriceFormats(d1, seasonId, name, { fiveASide, sevenASide });
  }
}

// One "price" per row; "five" and "seven" hold the names of the ticked prices.
export function priceFormatsFromForm(form: FormData): PriceFormats[] {
  const five = new Set(form.getAll("five").map(String));
  const seven = new Set(form.getAll("seven").map(String));
  return form.getAll("price").map((value) => ({ name: String(value), fiveASide: five.has(String(value)), sevenASide: seven.has(String(value)) }));
}

export async function peopleWithEmail(d1: D1Database, email: string): Promise<string[]> {
  if (!email) return [];
  const rows = await drizzle(d1).select({ id: people.id, email: people.email, payerEmails: people.payerEmails }).from(people);
  return rows
    .filter((p) => p.email?.toLowerCase() === email || p.payerEmails.some((e) => e.toLowerCase() === email))
    .map((p) => p.id);
}

async function matchPerson(d1: D1Database, email: string): Promise<string | null> {
  const found = await peopleWithEmail(d1, email);
  return found.length === 1 ? found[0] : null;
}

export async function importPayments(
  d1: D1Database,
  client: HelloAssoClient,
  seasonId: string,
): Promise<ImportResult | { error: PaymentError }> {
  const db = drizzle(d1);
  const [season] = await db.select().from(seasons).where(eq(seasons.id, seasonId));
  if (!season) return { error: "season" };
  if (!season.helloassoFormSlug) return { error: "formSlug" };
  const result: ImportResult = { created: 0, pending: 0, skipped: 0 };
  for (const p of await client.listMembershipPayments(season.helloassoFormSlug)) {
    count(result, await recordPayment(d1, seasonId, p));
  }
  return result;
}

type Outcome = "skipped" | "created" | "pending";

// A new row waiting for an Admin counts as created and as pending.
function count(result: ImportResult, outcome: Outcome) {
  if (outcome === "skipped") result.skipped++;
  else result.created++;
  if (outcome === "pending") result.pending++;
}

// One matching for the HelloAsso import and the first load.
async function recordPayment(d1: D1Database, seasonId: string, p: HelloAssoPayment): Promise<Outcome> {
  const db = drizzle(d1);
  const [known] = await db.select({ id: payments.id }).from(payments).where(eq(payments.helloassoId, p.id));
  if (known) return "skipped";
  const personId = await matchPerson(d1, p.payer.email);
  const paid = {
    helloassoId: p.id,
    seasonId,
    amountCents: p.amountCents,
    paidAt: p.date,
    payerEmail: p.payer.email,
    payerFirstName: p.payer.firstName,
    payerSurname: p.payer.lastName,
    priceName: p.priceName,
  };
  if (personId && (await confirmPayment(d1, personId, paid))) return "created";
  await db.insert(payments).values({
    ...paid,
    id: crypto.randomUUID(),
    personId,
    teamPreference: p.teamPreference,
    playerLevel: p.playerLevel,
    regularity: p.regularity,
  });
  if (p.priceName) await addPrices(d1, seasonId, [p.priceName]);
  if (!personId) return "pending";
  await giveMembership(d1, personId, { ...p, seasonId });
  return "created";
}

type HelloAssoPaid = Pick<
  typeof payments.$inferSelect,
  "helloassoId" | "seasonId" | "amountCents" | "paidAt" | "payerEmail" | "payerFirstName" | "payerSurname" | "priceName"
>;

// The HelloAsso Payment of an Unconfirmed Payment (same person, Season, price name and amount) completes it
// and makes it valid, and adds no second Payment. waitingId is the row of the HelloAsso Payment when it waited
// for an Admin: that row goes, so that one Payment stays.
async function confirmPayment(d1: D1Database, personId: string, p: HelloAssoPaid, waitingId?: string): Promise<boolean> {
  if (!p.priceName) return false;
  const db = drizzle(d1);
  const [unconfirmed] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.unconfirmed, true),
        eq(payments.personId, personId),
        eq(payments.seasonId, p.seasonId),
        eq(payments.priceName, p.priceName),
        eq(payments.amountCents, p.amountCents),
      ),
    )
    .limit(1);
  if (!unconfirmed) return false;
  const complete = db
    .update(payments)
    .set({
      helloassoId: p.helloassoId,
      unconfirmed: false,
      paidAt: p.paidAt,
      payerEmail: p.payerEmail,
      payerFirstName: p.payerFirstName,
      payerSurname: p.payerSurname,
    })
    .where(eq(payments.id, unconfirmed.id));
  // The HelloAsso number is unique: the waiting row goes first.
  if (waitingId) await db.batch([db.delete(payments).where(eq(payments.id, waitingId)), complete]);
  else await complete;
  return true;
}

export type FirstLoadResult = ImportResult & { failed: { line: number; reason: string }[] };

export async function firstLoad(
  d1: D1Database,
  seasonId: string,
  csv: string,
): Promise<FirstLoadResult | { error: PaymentError }> {
  if (!(await seasonExists(d1, seasonId))) return { error: "season" };
  const result: FirstLoadResult = { created: 0, pending: 0, skipped: 0, failed: [] };
  for (const row of paymentsFromExport(csv)) {
    if ("reason" in row) {
      result.failed.push(row);
      continue;
    }
    try {
      count(result, await recordPayment(d1, seasonId, row.payment));
    } catch {
      result.failed.push({ line: row.line, reason: "save" });
    }
  }
  return result;
}

async function getPayment(d1: D1Database, id: string) {
  const [payment] = await drizzle(d1).select().from(payments).where(eq(payments.id, id));
  return payment;
}

export async function linkPayment(d1: D1Database, paymentId: string, personId: string): Promise<{ error?: PaymentError }> {
  const payment = await getPayment(d1, paymentId);
  if (!payment) return { error: "payment" };
  if (payment.personId) return { error: "alreadyLinked" };
  const [person] = await drizzle(d1).select({ id: people.id }).from(people).where(eq(people.id, personId));
  if (!person) return { error: "person" };
  // The same rule as at import time, now that the Payment has its person.
  if (payment.tournamentId === null && (await confirmPayment(d1, personId, payment, paymentId))) return {};
  await drizzle(d1).update(payments).set({ personId }).where(eq(payments.id, paymentId));
  await giveMembership(d1, personId, payment);
  return {};
}

export async function createPersonFromPayment(d1: D1Database, paymentId: string): Promise<{ error?: PaymentError }> {
  const payment = await getPayment(d1, paymentId);
  if (!payment) return { error: "payment" };
  if (payment.personId) return { error: "alreadyLinked" };
  const base = {
    firstName: payment.payerFirstName || "-",
    surname: payment.payerSurname || "-",
    phone: null,
    gender: null,
    birthDate: null,
  };
  // An email another person already has can only be kept as a payer email.
  const created = await createPerson(d1, { ...base, email: payment.payerEmail || null, payerEmails: [] });
  const person =
    "id" in created
      ? created
      : await createPerson(d1, { ...base, email: null, payerEmails: [payment.payerEmail] });
  if (!("id" in person)) return { error: "person" };
  return linkPayment(d1, paymentId, person.id);
}

export function paymentFields(form: FormData) {
  const amountCents = parseEuros(String(form.get("amount") ?? ""));
  const paidAt = String(form.get("paidAt") ?? "").trim();
  if (amountCents === null) return { error: "amount" as const };
  if (!isDate(paidAt)) return { error: "date" as const };
  // A Payment is for a Sunday Tournament only when the form says so; else it is a Membership Fee.
  const tournamentId = String(form.get("type") ?? "").trim() === "tournament" ? String(form.get("tournamentId") ?? "").trim() : null;
  if (tournamentId === "") return { error: "tournament" as const };
  return { value: { amountCents, paidAt, tournamentId } };
}

export type ManualPayment = { seasonId: string; paidAt: string; amountCents: number; type: string };

export function manualPaymentFields(form: FormData): { value: ManualPayment; error?: undefined } | { error: PaymentError } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const amountCents = parseEuros(text("amount"), true);
  const paidAt = text("paidAt");
  if (amountCents === null) return { error: "amount" };
  if (!isDate(paidAt)) return { error: "date" };
  if (!text("type")) return { error: "type" };
  return { value: { seasonId: text("seasonId"), paidAt, amountCents, type: text("type") } };
}

// A record only: no Membership, no Formats, no change to the pro rata.
export async function addManualPayment(d1: D1Database, v: ManualPayment & { personId: string }): Promise<{ error?: PaymentError }> {
  const db = drizzle(d1);
  const [person] = await db.select({ id: people.id }).from(people).where(eq(people.id, v.personId));
  if (!person) return { error: "person" };
  if (!(await seasonExists(d1, v.seasonId))) return { error: "season" };
  const id = crypto.randomUUID();
  await db.insert(payments).values({
    id,
    helloassoId: `manual:${id}`,
    seasonId: v.seasonId,
    personId: v.personId,
    amountCents: v.amountCents,
    paidAt: v.paidAt,
    payerEmail: "",
    payerFirstName: "",
    payerSurname: "",
    manualType: v.type,
  });
  return {};
}

// With personId, only a Payment of that person.
export async function updateManualPayment(d1: D1Database, id: string, v: ManualPayment, personId?: string): Promise<{ error?: PaymentError }> {
  const payment = await getPayment(d1, id);
  if (!payment || (personId !== undefined && payment.personId !== personId)) return { error: "payment" };
  if (payment.manualType === null) return { error: "imported" };
  if (!(await seasonExists(d1, v.seasonId))) return { error: "season" };
  await drizzle(d1)
    .update(payments)
    .set({ seasonId: v.seasonId, paidAt: v.paidAt, amountCents: v.amountCents, manualType: v.type })
    .where(eq(payments.id, id));
  return {};
}

// Only a manual Payment: the next import would bring an imported one back.
// With personId, only a Payment of that person.
export async function deletePayment(d1: D1Database, id: string, personId?: string): Promise<{ error?: PaymentError }> {
  const payment = await getPayment(d1, id);
  if (!payment || (personId !== undefined && payment.personId !== personId)) return { error: "payment" };
  if (payment.manualType === null) return { error: "imported" };
  await drizzle(d1).delete(payments).where(eq(payments.id, id));
  return {};
}

// personId and tournamentId are left alone when absent. tournamentId null makes it a Membership Fee Payment.
export async function updatePayment(
  d1: D1Database,
  id: string,
  v: { amountCents: number; paidAt: string; personId?: string; tournamentId?: string | null },
): Promise<{ error?: PaymentError }> {
  const db = drizzle(d1);
  const payment = await getPayment(d1, id);
  if (!payment) return { error: "payment" };
  if (payment.manualType !== null) return { error: "manual" };
  if (v.personId !== undefined) {
    const [person] = await db.select({ id: people.id }).from(people).where(eq(people.id, v.personId));
    if (!person) return { error: "person" };
  }
  if (v.tournamentId) {
    const [tournament] = await db.select({ id: sundayTournaments.id }).from(sundayTournaments).where(eq(sundayTournaments.id, v.tournamentId));
    if (!tournament) return { error: "tournament" };
  }
  const { personId, ...rest } = v;
  await db.update(payments).set({ ...rest, ...(personId === undefined ? {} : { personId }) }).where(eq(payments.id, id));
  return {};
}

// The people a waiting Payment may belong to: those with the payer's e-mail, else those with the payer's name.
export function suggestPerson(
  payment: { payerEmail: string; payerFirstName: string; payerSurname: string },
  everyone: { id: string; firstName: string; surname: string; email: string | null; payerEmails: string[] }[],
): string | null {
  const email = payment.payerEmail.toLowerCase();
  const sameEmail = everyone.filter((p) => email && (p.email?.toLowerCase() === email || p.payerEmails.some((e) => e.toLowerCase() === email)));
  if (sameEmail.length) return sameEmail[0].id;
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return everyone.find((p) => same(p.firstName, payment.payerFirstName) && same(p.surname, payment.payerSurname))?.id ?? null;
}

export async function listAllPayments(d1: D1Database, seasonId: string) {
  const db = drizzle(d1);
  const rows = await db
    .select({
      id: payments.id,
      personId: payments.personId,
      firstName: people.firstName,
      surname: people.surname,
      email: people.email,
      amountCents: payments.amountCents,
      paidAt: payments.paidAt,
      payerEmail: payments.payerEmail,
      payerFirstName: payments.payerFirstName,
      payerSurname: payments.payerSurname,
      priceName: payments.priceName,
      tournamentId: payments.tournamentId,
      tournamentDate: sundayTournaments.date,
      manualType: payments.manualType,
      unconfirmed: payments.unconfirmed,
    })
    .from(payments)
    .leftJoin(people, eq(people.id, payments.personId))
    .leftJoin(sundayTournaments, eq(sundayTournaments.id, payments.tournamentId))
    .where(eq(payments.seasonId, seasonId))
    .orderBy(desc(payments.paidAt));
  const everyone = await db
    .select({ id: people.id, firstName: people.firstName, surname: people.surname, email: people.email, payerEmails: people.payerEmails })
    .from(people)
    .orderBy(asc(people.surname), asc(people.firstName));
  const tournaments = await db
    .select({ id: sundayTournaments.id, date: sundayTournaments.date })
    .from(sundayTournaments)
    .where(eq(sundayTournaments.seasonId, seasonId))
    .orderBy(asc(sundayTournaments.date));
  return {
    payments: rows.map((p) => ({ ...p, suggestedPersonId: p.personId ? null : suggestPerson(p, everyone) })),
    people: everyone.map(({ id, firstName, surname }) => ({ id, firstName, surname })),
    tournaments,
  };
}

export async function listSeasonsWithForms(d1: D1Database) {
  return drizzle(d1)
    .select({ id: seasons.id, name: seasons.name, helloassoFormSlug: seasons.helloassoFormSlug })
    .from(seasons)
    .orderBy(desc(seasons.startDate));
}

export async function paymentsOfPerson(d1: D1Database, personId: string) {
  return drizzle(d1)
    .select({
      id: payments.id,
      seasonId: seasons.id,
      seasonName: seasons.name,
      seasonStart: seasons.startDate,
      isCurrentSeason: seasons.isCurrent,
      amountCents: payments.amountCents,
      paidAt: payments.paidAt,
      priceName: payments.priceName,
      tournamentDate: sundayTournaments.date,
      manualType: payments.manualType,
      unconfirmed: payments.unconfirmed,
    })
    .from(payments)
    .innerJoin(seasons, eq(seasons.id, payments.seasonId))
    .leftJoin(sundayTournaments, eq(sundayTournaments.id, payments.tournamentId))
    .where(eq(payments.personId, personId))
    .orderBy(desc(payments.paidAt));
}

// For ended Memberships: the person's own imported Membership Fee Payments of that Season, or no pro rata.
export async function proRataFor(d1: D1Database, personId: string) {
  const db = drizzle(d1);
  const rows = await db
    .select({
      seasonId: memberships.seasonId,
      endDate: memberships.endDate,
      startDate: seasons.startDate,
      seasonEnd: seasons.endDate,
    })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .where(eq(memberships.personId, personId));
  const out: Record<string, number> = {};
  for (const m of rows) {
    if (!m.endDate) continue;
    const [sum] = await db
      .select({ total: sql<number | null>`sum(${payments.amountCents})` })
      .from(payments)
      .where(and(eq(payments.personId, personId), eq(payments.seasonId, m.seasonId), isNull(payments.tournamentId), isNull(payments.manualType)));
    if (sum?.total == null) continue;
    out[m.seasonId] = proRataCents({ startDate: m.startDate, endDate: m.seasonEnd }, m.endDate, sum.total);
  }
  return out;
}
