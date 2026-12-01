import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { medicalCertificates, memberships, people, seasons } from "./db/schema";
import { MAX_PHOTO_BYTES } from "./fields.server";
import { activeMembership } from "./memberships.server";
import { teamNamesByPerson } from "./teams.server";
import { requireAdherentView, requireAdminView, type View } from "./session.server";
import { isCurrentSeason, isDate, seasonExists } from "./seasons.server";

export type Viewer = { view: View | null; personId: string | null };
export type DocumentError = "file" | "validUntil" | "season";

const forbidden = () => new Response(null, { status: 403 });
const notFound = () => new Response(null, { status: 404 });

const sizeOk = (file: File) => file.size > 0 && file.size <= MAX_PHOTO_BYTES;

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
  if (!(await seasonExists(d1, seasonId))) return { error: "season" };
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

// A photo is addressed by its person's id, a certificate by its own id, a questionnaire by its Membership's id.
export async function readPersonFile(
  d1: D1Database,
  bucket: R2Bucket,
  viewer: Viewer,
  kind: "photo" | "certificate" | "questionnaire",
  id: string,
) {
  requireAdherentView(viewer.view);
  const db = drizzle(d1);
  let ownerId: string | undefined;
  let key: string | null | undefined;
  if (kind === "photo") {
    const [row] = await db.select({ photoKey: people.photoKey }).from(people).where(eq(people.id, id));
    ownerId = id;
    key = row?.photoKey;
  } else if (kind === "questionnaire") {
    const [row] = await db.select().from(memberships).where(eq(memberships.id, id));
    ownerId = row?.personId;
    key = row?.questionnaireKey;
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

export async function uploadQuestionnaire(d1: D1Database, bucket: R2Bucket, view: View | null, membershipId: string, file: File) {
  requireAdminView(view);
  if (!(file.type.startsWith("image/") || file.type === "application/pdf") || !sizeOk(file)) return { error: "file" as const };
  const db = drizzle(d1);
  const [membership] = await db.select({ key: memberships.questionnaireKey, personId: memberships.personId }).from(memberships).where(eq(memberships.id, membershipId));
  if (!membership) throw notFound();
  const key = `people/${membership.personId}/questionnaires/${crypto.randomUUID()}`;
  await bucket.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
  await db.update(memberships).set({ questionnaireKey: key, questionnaireReceived: true }).where(eq(memberships.id, membershipId));
  if (membership.key) await bucket.delete(membership.key);
  return {};
}

export async function setQuestionnaireReceived(d1: D1Database, view: View | null, membershipId: string, received: boolean) {
  requireAdminView(view);
  const updated = await drizzle(d1).update(memberships).set({ questionnaireReceived: received }).where(eq(memberships.id, membershipId)).returning({ id: memberships.id });
  if (updated.length === 0) throw notFound();
}

export async function setCertificateNeeded(d1: D1Database, view: View | null, membershipId: string, needed: boolean) {
  requireAdminView(view);
  const updated = await drizzle(d1).update(memberships).set({ medicalCertificateNeeded: needed }).where(eq(memberships.id, membershipId)).returning({ id: memberships.id });
  if (updated.length === 0) throw notFound();
}

// The health list: every current Adherent, with the Health Questionnaire and the Medical Certificate of the current Season.
// A certificate is received when a file is there, whatever its validity date. "Not known" counts as needed.
export async function listHealth(d1: D1Database, view: View | null, today: string) {
  requireAdminView(view);
  const db = drizzle(d1);
  const rows = await db
    .select({
      id: people.id,
      firstName: people.firstName,
      surname: people.surname,
      email: people.email,
      seasonId: seasons.id,
      membershipId: memberships.id,
      questionnaireReceived: memberships.questionnaireReceived,
      questionnaireKey: memberships.questionnaireKey,
      needed: memberships.medicalCertificateNeeded,
    })
    .from(memberships)
    .innerJoin(seasons, eq(seasons.id, memberships.seasonId))
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(and(isCurrentSeason, activeMembership(today)))
    .orderBy(asc(people.surname), asc(people.firstName));
  const certificates = await db
    .select({ id: medicalCertificates.id, personId: medicalCertificates.personId })
    .from(medicalCertificates)
    .innerJoin(seasons, eq(seasons.id, medicalCertificates.seasonId))
    .where(isCurrentSeason);
  const certificateOf = new Map(certificates.map((c) => [c.personId, c.id]));
  const teamNames = await teamNamesByPerson(d1, today);
  return rows.map(({ questionnaireKey, needed, ...r }) => {
    const certificateId = certificateOf.get(r.id) ?? null;
    const certificateNeeded = needed !== false;
    return {
      ...r,
      teams: teamNames.get(r.id) ?? [],
      hasQuestionnaireFile: questionnaireKey !== null,
      certificateNeeded,
      certificateId,
      toFollowUp: !r.questionnaireReceived || (certificateNeeded && certificateId === null),
    };
  });
}
