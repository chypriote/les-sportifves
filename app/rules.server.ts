import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { ruleDocuments, rulebooks } from "./db/schema";
import { type RulebookTab } from "./rules";
import { requireAdherentView, requireAdminView, type View } from "./session.server";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const notFound = () => new Response(null, { status: 404 });

export async function getRulebook(d1: D1Database, view: View | null, tab: RulebookTab) {
  requireAdherentView(view);
  const [row] = await drizzle(d1).select().from(rulebooks).where(eq(rulebooks.tab, tab));
  return { textFr: row?.textFr ?? "", textEn: row?.textEn ?? "" };
}

export async function saveRulebook(d1: D1Database, view: View | null, tab: RulebookTab, input: { textFr: string; textEn: string }) {
  requireAdminView(view);
  const values = { textFr: input.textFr.trim(), textEn: input.textEn.trim() || null };
  await drizzle(d1).insert(rulebooks).values({ tab, ...values }).onConflictDoUpdate({ target: rulebooks.tab, set: values });
}

export async function listRuleDocuments(d1: D1Database, view: View | null) {
  requireAdherentView(view);
  return drizzle(d1).select({ id: ruleDocuments.id, name: ruleDocuments.name }).from(ruleDocuments).orderBy(asc(ruleDocuments.name));
}

export async function addRuleDocument(
  d1: D1Database,
  bucket: R2Bucket,
  view: View | null,
  input: { name: string; file: File | null },
): Promise<{ error?: "name" | "file" }> {
  requireAdminView(view);
  const name = input.name.trim();
  if (!name) return { error: "name" };
  const { file } = input;
  if (!file || file.type !== "application/pdf" || file.size === 0 || file.size > MAX_DOCUMENT_BYTES) return { error: "file" };
  const id = crypto.randomUUID();
  const r2Key = `rule-documents/${id}`;
  await bucket.put(r2Key, file.stream(), { httpMetadata: { contentType: file.type } });
  await drizzle(d1).insert(ruleDocuments).values({ id, name, r2Key });
  return {};
}

export async function removeRuleDocument(d1: D1Database, bucket: R2Bucket, view: View | null, id: string) {
  requireAdminView(view);
  const db = drizzle(d1);
  const [row] = await db.select().from(ruleDocuments).where(eq(ruleDocuments.id, id));
  if (!row) return;
  await db.delete(ruleDocuments).where(eq(ruleDocuments.id, id));
  await bucket.delete(row.r2Key);
}

export async function readRuleDocument(d1: D1Database, bucket: R2Bucket, view: View | null, id: string) {
  requireAdherentView(view);
  const [row] = await drizzle(d1).select({ r2Key: ruleDocuments.r2Key }).from(ruleDocuments).where(eq(ruleDocuments.id, id));
  const object = row ? await bucket.get(row.r2Key) : null;
  if (!object) throw notFound();
  return object;
}
