import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { fieldPhotos, fields, shoeAdvice } from "../app/db/schema";
import { getField, saveField, type FieldInput } from "../app/fields.server";
import {
  deleteShoeAdvice,
  getShoeAdvice,
  listShoeAdvice,
  listShoeAdviceUsage,
  readShoePicture,
  saveShoeAdvice,
  type ShoeAdviceInput,
} from "../app/shoe-advice.server";
import type { View } from "../app/views.server";

const db = drizzle(env.DB);

const image = (type = "image/png", bytes = [1, 2, 3]) => new File([new Uint8Array(bytes)], "a.png", { type });
const indoor: ShoeAdviceInput = {
  nameFr: "Chaussures de salle",
  nameEn: "",
  textFr: "Semelles non marquantes",
  textEn: "",
  picture: image(),
};
const field = (shoeAdviceId: string, name = "Stade Nord"): FieldInput => ({
  name,
  address: "1 rue du Stade",
  isUsed: true,
  fiveASide: true,
  sevenASide: false,
  descriptionFr: "Synthétique",
  descriptionEn: "",
  shoeAdviceId,
  mapsUrl: "",
});

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await db.delete(fieldPhotos);
  await db.delete(fields);
  await db.delete(shoeAdvice);
});

async function make(input: ShoeAdviceInput = indoor) {
  const res = await saveShoeAdvice(env.DB, env.FILES, "admin", null, input);
  if (!("id" in res)) throw new Error("not saved");
  return res.id;
}

describe("shoe advice records", () => {
  it("keep a name, a text and a picture, with English optional", async () => {
    const id = await make();
    expect(await getShoeAdvice(env.DB, "admin", id)).toMatchObject({
      nameFr: "Chaussures de salle",
      nameEn: null,
      textFr: "Semelles non marquantes",
      textEn: null,
    });
    const object = await readShoePicture(env.DB, env.FILES, "adherent", id);
    expect(object.httpMetadata?.contentType).toBe("image/png");
    expect(new Uint8Array(await object.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("need a French name, a French text and an image picture", async () => {
    const bad = { ...indoor, nameFr: " ", textFr: "", picture: image("application/pdf") };
    expect(await saveShoeAdvice(env.DB, env.FILES, "admin", null, bad)).toEqual({
      errors: { nameFr: true, textFr: true, picture: true },
    });
    expect(await saveShoeAdvice(env.DB, env.FILES, "admin", null, { ...indoor, picture: null })).toEqual({
      errors: { picture: true },
    });
    expect(await db.select().from(shoeAdvice)).toHaveLength(0);
  });

  it("refuse an SVG picture", async () => {
    expect(await saveShoeAdvice(env.DB, env.FILES, "admin", null, { ...indoor, picture: image("image/svg+xml") })).toEqual({
      errors: { picture: true },
    });
  });

  it("are edited; the picture stays when none is sent and is replaced when one is", async () => {
    const id = await make();
    await saveShoeAdvice(env.DB, env.FILES, "admin", id, { ...indoor, nameEn: "Indoor shoes", picture: null });
    expect(await getShoeAdvice(env.DB, "admin", id)).toMatchObject({ nameEn: "Indoor shoes" });
    expect(new Uint8Array(await (await readShoePicture(env.DB, env.FILES, "admin", id)).arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    await saveShoeAdvice(env.DB, env.FILES, "admin", id, { ...indoor, picture: image("image/jpeg", [9]) });
    const object = await readShoePicture(env.DB, env.FILES, "admin", id);
    expect(object.httpMetadata?.contentType).toBe("image/jpeg");
    expect((await env.FILES.list({ prefix: `shoe-advice/${id}/` })).objects).toHaveLength(1);
    await expect(saveShoeAdvice(env.DB, env.FILES, "admin", "nope", indoor)).rejects.toMatchObject({ status: 404 });
  });

  it("list by name for Admins", async () => {
    await make({ ...indoor, nameFr: "Crampons moulés" });
    await make();
    expect((await listShoeAdvice(env.DB, "admin")).map((r) => r.nameFr)).toEqual(["Chaussures de salle", "Crampons moulés"]);
  });

  it("are managed by Admins only; Adherents read the picture", async () => {
    const id = await make();
    for (const view of [null, "visitor", "adherent"] as (View | null)[]) {
      const forbidden = { status: 403 };
      await expect(saveShoeAdvice(env.DB, env.FILES, view, null, indoor)).rejects.toMatchObject(forbidden);
      await expect(saveShoeAdvice(env.DB, env.FILES, view, id, indoor)).rejects.toMatchObject(forbidden);
      await expect(listShoeAdvice(env.DB, view)).rejects.toMatchObject(forbidden);
      await expect(getShoeAdvice(env.DB, view, id)).rejects.toMatchObject(forbidden);
    }
    await expect(readShoePicture(env.DB, env.FILES, "visitor", id)).rejects.toMatchObject({ status: 403 });
    await expect(readShoePicture(env.DB, env.FILES, "adherent", "nope")).rejects.toMatchObject({ status: 404 });
  });
});

describe("shoe advice on Fields", () => {
  it("is one record that many Fields share", async () => {
    const id = await make();
    const a = await saveField(env.DB, "admin", null, field(id, "A"));
    const b = await saveField(env.DB, "admin", null, field(id, "B"));
    await saveShoeAdvice(env.DB, env.FILES, "admin", id, { ...indoor, textFr: "Nouveau texte", picture: null });
    for (const res of [a, b]) {
      const { field: f, shoeAdvice: advice } = await getField(env.DB, "adherent", (res as { id: string }).id);
      expect(f.shoeAdviceId).toBe(id);
      expect(advice).toMatchObject({ id, nameFr: "Chaussures de salle", textFr: "Nouveau texte" });
    }
  });

  it("needs a record that exists, or none", async () => {
    const none = await saveField(env.DB, "admin", null, field(""));
    expect(none).toHaveProperty("id");
    await db.delete(fields);
    expect(await saveField(env.DB, "admin", null, field("nope"))).toEqual({ errors: { shoeAdvice: true } });
    expect(await db.select().from(fields)).toHaveLength(0);
  });

  it("takes a record on an away Field", async () => {
    const id = await make();
    const res = await saveField(env.DB, "admin", null, { ...field(id), isUsed: false });
    const { field: f, shoeAdvice: advice } = await getField(env.DB, "admin", (res as { id: string }).id);
    expect(f.shoeAdviceId).toBe(id);
    expect(advice).toMatchObject({ id });
  });
});

describe("shoe advice usage and delete", () => {
  it("counts the Fields that use a record, by name", async () => {
    const used = await make();
    const unused = await make({ ...indoor, nameFr: "Crampons moulés" });
    await saveField(env.DB, "admin", null, field(used, "B"));
    await saveField(env.DB, "admin", null, field(used, "A"));
    const rows = await listShoeAdviceUsage(env.DB, "admin");
    expect(rows.find((r) => r.id === used)?.fieldNames).toEqual(["A", "B"]);
    expect(rows.find((r) => r.id === unused)?.fieldNames).toEqual([]);
    await expect(listShoeAdviceUsage(env.DB, "adherent")).rejects.toMatchObject({ status: 403 });
  });

  it("deletes a record that Fields use; those Fields keep no shoe advice", async () => {
    const id = await make();
    const res = await saveField(env.DB, "admin", null, field(id));
    await deleteShoeAdvice(env.DB, env.FILES, "admin", id);
    expect(await db.select().from(shoeAdvice)).toHaveLength(0);
    expect((await env.FILES.list({ prefix: `shoe-advice/${id}/` })).objects).toHaveLength(0);
    const { field: f, shoeAdvice: advice } = await getField(env.DB, "admin", (res as { id: string }).id);
    expect(f.shoeAdviceId).toBeNull();
    expect(advice).toBeNull();
  });

  it("is deleted by Admins only", async () => {
    const id = await make();
    await expect(deleteShoeAdvice(env.DB, env.FILES, "adherent", id)).rejects.toMatchObject({ status: 403 });
    await expect(deleteShoeAdvice(env.DB, env.FILES, "admin", "nope")).rejects.toMatchObject({ status: 404 });
  });
});
