import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { MAX_PHOTO_BYTES } from "./fields.server";
import { shoeAdvice } from "./db/schema";
import { requireAdherentView, requireAdminView, type View } from "./views.server";

export type ShoeAdviceInput = {
  nameFr: string;
  nameEn: string;
  textFr: string;
  textEn: string;
  picture: File | null;
};
export type ShoeAdviceErrors = Partial<Record<"nameFr" | "textFr" | "picture", true>>;

const notFound = () => new Response(null, { status: 404 });
const blank = (s: string) => (s.trim() === "" ? null : s.trim());
// SVG can carry scripts and the picture is served from our own origin.
const isPicture = (f: File) => f.type.startsWith("image/") && f.type !== "image/svg+xml" && f.size > 0 && f.size <= MAX_PHOTO_BYTES;

export async function listShoeAdvice(d1: D1Database, view: View | null) {
  requireAdminView(view);
  return drizzle(d1).select().from(shoeAdvice).orderBy(asc(shoeAdvice.nameFr));
}

export async function getShoeAdvice(d1: D1Database, view: View | null, id: string) {
  requireAdminView(view);
  const [row] = await drizzle(d1).select().from(shoeAdvice).where(eq(shoeAdvice.id, id));
  if (!row) throw notFound();
  return row;
}

// The picture is required for a new record. On an edit it is kept unless a new one is sent.
export async function saveShoeAdvice(
  d1: D1Database,
  bucket: R2Bucket,
  view: View | null,
  id: string | null,
  input: ShoeAdviceInput,
): Promise<{ id: string } | { errors: ShoeAdviceErrors }> {
  requireAdminView(view);
  const db = drizzle(d1);
  const [existing] = id ? await db.select().from(shoeAdvice).where(eq(shoeAdvice.id, id)) : [];
  if (id && !existing) throw notFound();
  const errors: ShoeAdviceErrors = {};
  if (!input.nameFr.trim()) errors.nameFr = true;
  if (!input.textFr.trim()) errors.textFr = true;
  if (input.picture ? !isPicture(input.picture) : !existing?.r2Key) errors.picture = true;
  if (Object.keys(errors).length) return { errors };
  const values = {
    nameFr: input.nameFr.trim(),
    nameEn: blank(input.nameEn),
    textFr: input.textFr.trim(),
    textEn: blank(input.textEn),
  };
  const savedId = id ?? crypto.randomUUID();
  let r2Key = existing?.r2Key ?? null;
  if (input.picture) {
    r2Key = `shoe-advice/${savedId}/${crypto.randomUUID()}`;
    await bucket.put(r2Key, input.picture.stream(), { httpMetadata: { contentType: input.picture.type } });
  }
  if (id) await db.update(shoeAdvice).set({ ...values, r2Key }).where(eq(shoeAdvice.id, id));
  else await db.insert(shoeAdvice).values({ id: savedId, ...values, r2Key });
  if (existing?.r2Key && existing.r2Key !== r2Key) await bucket.delete(existing.r2Key);
  return { id: savedId };
}

export async function readShoePicture(d1: D1Database, bucket: R2Bucket, view: View | null, id: string) {
  requireAdherentView(view);
  const [row] = await drizzle(d1).select({ r2Key: shoeAdvice.r2Key }).from(shoeAdvice).where(eq(shoeAdvice.id, id));
  const object = row?.r2Key ? await bucket.get(row.r2Key) : null;
  if (!object) throw notFound();
  return object;
}
