import { and, asc, desc, eq, gt, lt, max } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { fieldPhotos, fields, settings, shoeAdvice, sundayTournaments } from "./db/schema";
import { requireAdherentView, requireAdminView, type View } from "./session.server";

export type PhotoKind = "guide" | "field";
export type FieldInput = {
  name: string;
  address: string;
  isUsed: boolean;
  fiveASide: boolean;
  sevenASide: boolean;
  descriptionFr: string;
  descriptionEn: string;
  shoeAdviceId: string;
  mapsUrl: string;
};
export type FieldErrors = Partial<Record<"name" | "address" | "format" | "descriptionFr" | "shoeAdvice" | "mapsUrl", true>>;

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const notFound = () => new Response(null, { status: 404 });

const blank = (s: string) => (s.trim() === "" ? null : s.trim());

export function validateField(input: FieldInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.name.trim()) errors.name = true;
  if (!input.address.trim()) errors.address = true;
  if (!input.isUsed) return errors;
  if (!input.fiveASide && !input.sevenASide) errors.format = true;
  if (!input.descriptionFr.trim()) errors.descriptionFr = true;
  if (input.mapsUrl.trim() && !/^https:\/\/\S+$/.test(input.mapsUrl.trim())) errors.mapsUrl = true;
  return errors;
}

// Fields the association uses, in the order the Admins set. Away Fields have no page and are not listed.
// coverId: the first photo of the Field, for its card.
export async function listFields(d1: D1Database, view: View | null) {
  requireAdherentView(view);
  const db = drizzle(d1);
  const rows = await db.select().from(fields).where(eq(fields.isUsed, true)).orderBy(asc(fields.position), asc(fields.name));
  const photos = await db
    .select({ id: fieldPhotos.id, fieldId: fieldPhotos.fieldId })
    .from(fieldPhotos)
    .where(eq(fieldPhotos.kind, "field"))
    .orderBy(asc(fieldPhotos.position));
  return rows.map((f) => ({ ...f, coverId: photos.find((p) => p.fieldId === f.id)?.id ?? null }));
}

export async function getField(d1: D1Database, view: View | null, id: string) {
  requireAdherentView(view);
  const db = drizzle(d1);
  const [field] = await db.select().from(fields).where(eq(fields.id, id));
  if (!field || (!field.isUsed && view !== "admin")) throw notFound();
  const photos = await db
    .select()
    .from(fieldPhotos)
    .where(eq(fieldPhotos.fieldId, id))
    .orderBy(asc(fieldPhotos.kind), asc(fieldPhotos.position));
  const [advice] = field.shoeAdviceId ? await db.select().from(shoeAdvice).where(eq(shoeAdvice.id, field.shoeAdviceId)) : [];
  return {
    field,
    shoeAdvice: advice ? { ...advice, r2Key: undefined, hasPicture: advice.r2Key !== null } : null,
    guide: photos.filter((p) => p.kind === "guide"),
    photos: photos.filter((p) => p.kind === "field"),
  };
}

export async function saveField(
  d1: D1Database,
  view: View | null,
  id: string | null,
  input: FieldInput,
): Promise<{ id: string } | { errors: FieldErrors }> {
  requireAdminView(view);
  const errors = validateField(input);
  const db = drizzle(d1);
  // A shoe advice is optional, on every Field. A chosen one must exist.
  if (input.shoeAdviceId) {
    const [advice] = await db.select({ id: shoeAdvice.id }).from(shoeAdvice).where(eq(shoeAdvice.id, input.shoeAdviceId));
    if (!advice) errors.shoeAdvice = true;
  }
  if (Object.keys(errors).length) return { errors };
  const used = input.isUsed;
  const values = {
    name: input.name.trim(),
    address: input.address.trim(),
    isUsed: used,
    fiveASide: used && input.fiveASide,
    sevenASide: used && input.sevenASide,
    descriptionFr: used ? blank(input.descriptionFr) : null,
    descriptionEn: used ? blank(input.descriptionEn) : null,
    shoeAdviceId: input.shoeAdviceId || null,
    mapsUrl: used ? blank(input.mapsUrl) : null,
  };
  if (id === null) {
    id = crypto.randomUUID();
    const [{ last }] = await db.select({ last: max(fields.position) }).from(fields);
    await db.insert(fields).values({ id, ...values, position: (last ?? 0) + 1 });
  } else {
    const [row] = await db.update(fields).set(values).where(eq(fields.id, id)).returning({ id: fields.id });
    if (!row) throw notFound();
  }
  return { id };
}

// A Field that a Sunday Tournament uses, or that is the Tournament Field, stays.
export async function deleteField(d1: D1Database, view: View | null, id: string): Promise<{ error?: "fieldInUse" }> {
  requireAdminView(view);
  const db = drizzle(d1);
  const [tournament] = await db.select({ id: sundayTournaments.id }).from(sundayTournaments).where(eq(sundayTournaments.fieldId, id)).limit(1);
  const [setting] = await db.select({ key: settings.key }).from(settings).where(and(eq(settings.key, "tournamentFieldId"), eq(settings.value, id)));
  if (tournament || setting) return { error: "fieldInUse" };
  const [row] = await db.delete(fields).where(eq(fields.id, id)).returning({ id: fields.id });
  if (!row) throw notFound();
  return {};
}

export async function reorderFields(d1: D1Database, view: View | null, ids: string[]) {
  requireAdminView(view);
  if (ids.length === 0) return;
  await d1.batch(ids.map((id, i) => d1.prepare("UPDATE fields SET position = ? WHERE id = ?").bind(i + 1, id)));
}

export type PhotoInput = { kind: PhotoKind; file: File; captionFr: string; captionEn: string };

export async function addPhoto(d1: D1Database, bucket: R2Bucket, view: View | null, fieldId: string, input: PhotoInput) {
  requireAdminView(view);
  const { file, kind } = input;
  const captionFr = input.captionFr.trim();
  if (!file.type.startsWith("image/") || file.size === 0 || file.size > MAX_PHOTO_BYTES) return { error: "file" as const };
  if (!captionFr) return { error: "caption" as const };
  const db = drizzle(d1);
  const [field] = await db.select({ isUsed: fields.isUsed }).from(fields).where(eq(fields.id, fieldId));
  if (!field?.isUsed) throw notFound();
  const [{ last }] = await db
    .select({ last: max(fieldPhotos.position) })
    .from(fieldPhotos)
    .where(and(eq(fieldPhotos.fieldId, fieldId), eq(fieldPhotos.kind, kind)));
  const id = crypto.randomUUID();
  const r2Key = `fields/${fieldId}/${id}`;
  await bucket.put(r2Key, file.stream(), { httpMetadata: { contentType: file.type } });
  await db.insert(fieldPhotos).values({
    id,
    fieldId,
    kind,
    position: (last ?? 0) + 1,
    r2Key,
    captionFr,
    captionEn: blank(input.captionEn),
  });
  return { id };
}

export async function updateCaption(
  d1: D1Database,
  view: View | null,
  photoId: string,
  captionFr: string,
  captionEn: string,
) {
  requireAdminView(view);
  if (!captionFr.trim()) return { error: "caption" as const };
  await drizzle(d1)
    .update(fieldPhotos)
    .set({ captionFr: captionFr.trim(), captionEn: blank(captionEn) })
    .where(eq(fieldPhotos.id, photoId));
  return {};
}

export async function deletePhoto(d1: D1Database, bucket: R2Bucket, view: View | null, photoId: string) {
  requireAdminView(view);
  const db = drizzle(d1);
  const [photo] = await db.delete(fieldPhotos).where(eq(fieldPhotos.id, photoId)).returning();
  if (photo) await bucket.delete(photo.r2Key);
}

export async function movePhoto(d1: D1Database, view: View | null, photoId: string, direction: "up" | "down") {
  requireAdminView(view);
  const db = drizzle(d1);
  const [photo] = await db.select().from(fieldPhotos).where(eq(fieldPhotos.id, photoId));
  if (!photo) throw notFound();
  const sameList = and(eq(fieldPhotos.fieldId, photo.fieldId), eq(fieldPhotos.kind, photo.kind));
  const up = direction === "up";
  const [neighbour] = await db
    .select()
    .from(fieldPhotos)
    .where(and(sameList, up ? lt(fieldPhotos.position, photo.position) : gt(fieldPhotos.position, photo.position)))
    .orderBy(up ? desc(fieldPhotos.position) : asc(fieldPhotos.position))
    .limit(1);
  if (!neighbour) return;
  await d1.batch([
    d1.prepare("UPDATE field_photos SET position = ? WHERE id = ?").bind(neighbour.position, photo.id),
    d1.prepare("UPDATE field_photos SET position = ? WHERE id = ?").bind(photo.position, neighbour.id),
  ]);
}

export async function readPhoto(d1: D1Database, bucket: R2Bucket, view: View | null, photoId: string) {
  requireAdherentView(view);
  const [photo] = await drizzle(d1).select().from(fieldPhotos).where(eq(fieldPhotos.id, photoId));
  const object = photo && (await bucket.get(photo.r2Key));
  if (!object) throw notFound();
  return object;
}
