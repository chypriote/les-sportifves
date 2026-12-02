import { and, asc, eq, gt, lt, max, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sections } from "./db/schema";
import { emptyContent, joinFormUrl, withJoinLinks, type Content, type Kind, type Page, type Section } from "./sections";
import { getCurrentSeason } from "./seasons.server";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type Row = typeof sections.$inferSelect;

function toSection(row: Row): Section {
  return { ...row, content: { ...emptyContent(), ...JSON.parse(row.content) } };
}

export async function listSections(d1: D1Database, page: Page): Promise<Section[]> {
  const rows = await drizzle(d1).select().from(sections).where(eq(sections.page, page)).orderBy(asc(sections.position));
  return rows.map(toSection);
}

export async function getSection(d1: D1Database, id: string): Promise<Section | null> {
  const [row] = await drizzle(d1).select().from(sections).where(eq(sections.id, id));
  return row ? toSection(row) : null;
}

export async function addSection(d1: D1Database, page: Page, kind: Kind, content: Content = emptyContent()): Promise<string> {
  const db = drizzle(d1);
  const [{ last }] = await db.select({ last: max(sections.position) }).from(sections).where(eq(sections.page, page));
  const id = crypto.randomUUID();
  await db
    .insert(sections)
    .values({ id, page, kind, position: (last ?? -1) + 1, content: JSON.stringify(content) });
  return id;
}

export async function saveSection(d1: D1Database, id: string, content: Content): Promise<void> {
  await drizzle(d1).update(sections).set({ content: JSON.stringify(content) }).where(eq(sections.id, id));
}

export async function moveSection(d1: D1Database, id: string, direction: "up" | "down"): Promise<void> {
  const db = drizzle(d1);
  const current = await getSection(d1, id);
  if (!current) return;
  const [neighbour] = await db
    .select()
    .from(sections)
    .where(
      and(
        eq(sections.page, current.page),
        direction === "up" ? lt(sections.position, current.position) : gt(sections.position, current.position),
      ),
    )
    .orderBy(direction === "up" ? sql`${sections.position} desc` : asc(sections.position))
    .limit(1);
  if (!neighbour) return;
  // Positions are unique per page, so park the first one out of the way during the swap.
  await db.batch([
    db.update(sections).set({ position: -1 }).where(eq(sections.id, id)),
    db.update(sections).set({ position: current.position }).where(eq(sections.id, neighbour.id)),
    db.update(sections).set({ position: neighbour.position }).where(eq(sections.id, id)),
  ]);
}

// Gives the Sections of a page the order of ids. Ids of other pages and unknown ids are ignored; Sections not listed go last.
export async function reorderSections(d1: D1Database, page: Page, ids: string[]): Promise<void> {
  const current = await listSections(d1, page);
  const known = new Set(current.map((s) => s.id));
  const wanted = [...new Set(ids)].filter((id) => known.has(id));
  const order = [...wanted, ...current.map((s) => s.id).filter((id) => !wanted.includes(id))];
  if (order.every((id, i) => id === current[i].id)) return;
  // Positions are unique per page: park every Section out of range, then number them.
  await d1.batch([
    d1.prepare("UPDATE sections SET position = -1 - position WHERE page = ?").bind(page),
    ...order.map((id, i) => d1.prepare("UPDATE sections SET position = ? WHERE id = ?").bind(i, id)),
  ]);
}

export async function removeSection(d1: D1Database, id: string): Promise<void> {
  await drizzle(d1).delete(sections).where(eq(sections.id, id));
}

export async function storeImage(files: R2Bucket, file: File): Promise<string> {
  const key = `sections/${crypto.randomUUID()}`;
  await files.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return key;
}

// Returns an error code, or null when the upload is acceptable.
export function checkImage(file: File): "imageType" | "imageSize" | null {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return "imageType";
  return file.size > MAX_IMAGE_BYTES ? "imageSize" : null;
}

export async function listLinkedSections(d1: D1Database, page: Page, organization: string | undefined): Promise<Section[]> {
  const url = joinFormUrl(organization, (await getCurrentSeason(d1))?.helloassoFormSlug ?? null);
  return (await listSections(d1, page)).map((section) => withJoinLinks(section, url));
}

// The picture of a form field: the chosen file, else the picture at the address given. Returns an error code, a File, or null when the field is empty.
export async function readImage(form: FormData, name: string): Promise<File | "imageType" | "imageSize" | "imageUrl" | null> {
  let file = form.get(name);
  if (!(file instanceof File) || file.size === 0) {
    file = null;
    const address = String(form.get(`${name}Url`) ?? "").trim();
    if (address) {
      if (!/^https?:\/\//i.test(address)) return "imageUrl";
      try {
        const response = await fetch(address);
        if (!response.ok) return "imageUrl";
        const blob = await response.blob();
        file = new File([blob], "image", { type: blob.type });
      } catch {
        return "imageUrl";
      }
    }
  }
  if (!file) return null;
  return checkImage(file) ?? file;
}
