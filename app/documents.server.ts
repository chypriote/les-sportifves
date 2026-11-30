import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { medicalCertificates, memberships, people, seasons } from "./db/schema";
import { MAX_PHOTO_BYTES } from "./fields.server";
import { activeMembership } from "./memberships.server";
import { teamNamesByPerson } from "./teams.server";
import { requireAdminView, type View } from "./views.server";

export type Viewer = { view: View | null; personId: string | null };
export type DocumentError = "file" | "validUntil" | "season";

const forbidden = () => new Response(null, { status: 403 });
const notFound = () => new Response(null, { status: 404 });

const sizeOk = (file: File) => file.size > 0 && file.size <= MAX_PHOTO_BYTES;
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toISOString().startsWith(value);

export async function uploadPhoto(d1: D1Database, bucket: R2Bucket, view: View | null, personId: string, file: File) {
  requireAdminView(view);
  if (!file.type.startsWith("image/") || !sizeOk(file)) return { error: "file" as const };
  const db = drizzle(d1);
  const [person] = await db.select({ photoKey: people.photoKey }).from(people).where(eq(people.id, personId));
  if (!person) throw notFound();
  const key = `people/${personId}/photo/${crypto.randomUUID()}`;
  await bucket.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
  await db.update(people).set({ photoKey: key }).where(eq(people.id, personId));
  if (person.photoKey) await bucket.delete(person.photoKey);
  return {};
}

export type CertificateInput = { personId: string; seasonId: string; validUntil: string; file: File };

export async function uploadCertificate(
  d1: D1Database,
  bucket: R2Bucket,
  view: View | null,
  input: CertificateInput,
): Promise<{ error?: DocumentError }> {
  requireAdminView(view);
  const { personId, seasonId, file } = input;
  const validUntil = input.validUntil.trim();
  if (!isDate(validUntil)) return { error: "validUntil" };
  if (!(file.type.startsWith("image/") || file.type === "application/pdf") || !sizeOk(file)) return { error: "file" };
  const db = drizzle(d1);
  const [season] = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.id, seasonId));
  if (!season) return { error: "season" };
  const [person] = await db.select({ id: people.id }).from(people).where(eq(people.id, personId));
  if (!person) throw notFound();
  const [old] = await db
    .select()
    .from(medicalCertificates)
    .where(and(eq(medicalCertificates.personId, personId), eq(medicalCertificates.seasonId, seasonId)));
  const r2Key = `people/${personId}/certificates/${crypto.randomUUID()}`;
  await bucket.put(r2Key, file.stream(), { httpMetadata: { contentType: file.type } });
  if (old) {
    await db.update(medicalCertificates).set({ validUntil, r2Key }).where(eq(medicalCertificates.id, old.id));
    await bucket.delete(old.r2Key);
  } else {
    await db.insert(medicalCertificates).values({ id: crypto.randomUUID(), personId, seasonId, validUntil, r2Key });
  }
  return {};
}

export function listCertificates(d1: D1Database, personId: string) {
  return drizzle(d1)
    .select({ id: medicalCertificates.id, seasonName: seasons.name, validUntil: medicalCertificates.validUntil })
    .from(medicalCertificates)
    .innerJoin(seasons, eq(seasons.id, medicalCertificates.seasonId))
    .where(eq(medicalCertificates.personId, personId))
    .orderBy(asc(seasons.startDate));
}

// A photo is addressed by its person's id, a certificate by its own id.
export async function readPersonFile(
  d1: D1Database,
  bucket: R2Bucket,
  viewer: Viewer,
  kind: "photo" | "certificate",
  id: string,
) {
  if (viewer.view !== "admin" && viewer.view !== "adherent") throw forbidden();
  const db = drizzle(d1);
  let ownerId: string | undefined;
  let key: string | null | undefined;
  if (kind === "photo") {
    const [row] = await db.select({ photoKey: people.photoKey }).from(people).where(eq(people.id, id));
    ownerId = id;
    key = row?.photoKey;
  } else {
    const [row] = await db.select().from(medicalCertificates).where(eq(medicalCertificates.id, id));
    ownerId = row?.personId;
    key = row?.r2Key;
  }
  if (!key || !ownerId) throw notFound();
  if (viewer.view !== "admin" && viewer.personId !== ownerId) throw forbidden();
  const object = await bucket.get(key);
  if (!object) throw notFound();
  return object;
}

// Valid: a certificate of the current Season whose validity date is today or later.
// expiredOn is the validity date of an expired certificate of the current Season, or null when there is none.
export async function listMissingCertificates(d1: D1Database, view: View | null, today: string) {
  requireAdminView(view);
  const db = drizzle(d1);
  const rows = await db
    .select({ id: people.id, firstName: people.firstName, surname: people.surname, email: people.email, seasonId: seasons.id })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(and(eq(seasons.isCurrent, true), activeMembership(today)))
    .orderBy(asc(people.surname), asc(people.firstName));
  const certificates = await db
    .select({ personId: medicalCertificates.personId, validUntil: medicalCertificates.validUntil })
    .from(medicalCertificates)
    .innerJoin(seasons, eq(seasons.id, medicalCertificates.seasonId))
    .where(eq(seasons.isCurrent, true));
  const validUntil = new Map(certificates.map((c) => [c.personId, c.validUntil]));
  const teamNames = await teamNamesByPerson(d1, today);
  return rows
    .filter((r) => (validUntil.get(r.id) ?? "") < today)
    .map((r) => ({ ...r, teams: teamNames.get(r.id) ?? [], expiredOn: validUntil.get(r.id) ?? null }));
}
