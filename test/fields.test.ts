import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { fieldPhotos, fields, shoeAdvice } from "../app/db/schema";
import {
  addPhoto,
  deletePhoto,
  getField,
  listFields,
  movePhoto,
  readPhoto,
  reorderFields,
  saveField,
  updateCaption,
  type FieldInput,
} from "../app/fields.server";
import { localized } from "../app/i18n";
import type { View } from "../app/views.server";

const db = drizzle(env.DB);

const used: FieldInput = {
  name: "Stade Nord",
  address: "1 rue du Stade, Paris",
  isUsed: true,
  fiveASide: true,
  sevenASide: false,
  descriptionFr: "Synthétique",
  descriptionEn: "",
  shoeAdviceId: "crampons",
  mapsUrl: "https://maps.app.goo.gl/abc",
};
const away: FieldInput = { ...used, name: "Chez l'adversaire", address: "2 avenue Foch", isUsed: false };

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await db.delete(fieldPhotos);
  await db.delete(fields);
  await db.delete(shoeAdvice);
  await db.insert(shoeAdvice).values({ id: "crampons", nameFr: "Crampons moulés", textFr: "Pour le synthétique" });
});

async function make(input: FieldInput) {
  const res = await saveField(env.DB, "admin", null, input);
  if (!("id" in res)) throw new Error("not saved");
  return res.id;
}

const image = (name = "a.png", type = "image/png") => new File([new Uint8Array([1, 2, 3])], name, { type });
const photo = (kind: "guide" | "field" = "guide", captionFr = "Entrée") => ({
  kind,
  file: image(),
  captionFr,
  captionEn: "",
});

describe("what a Field has", () => {
  it("keeps every detail of a Field the association uses", async () => {
    const id = await make({ ...used, fiveASide: true, sevenASide: true, descriptionEn: "Artificial turf" });
    const { field } = await getField(env.DB, "admin", id);
    expect(field).toMatchObject({
      name: "Stade Nord",
      address: "1 rue du Stade, Paris",
      isUsed: true,
      fiveASide: true,
      sevenASide: true,
      descriptionFr: "Synthétique",
      descriptionEn: "Artificial turf",
      shoeAdviceId: "crampons",
      mapsUrl: "https://maps.app.goo.gl/abc",
    });
  });

  it("needs at least one Format and a French description", async () => {
    const res = await saveField(env.DB, "admin", null, {
      ...used,
      fiveASide: false,
      descriptionFr: " ",
    });
    expect(res).toEqual({ errors: { format: true, descriptionFr: true } });
    expect(await db.select().from(fields)).toHaveLength(0);
  });

  it("links a shoe advice that exists, and accepts none", async () => {
    expect(await saveField(env.DB, "admin", null, { ...used, shoeAdviceId: "nope" })).toEqual({ errors: { shoeAdvice: true } });
    const id = await make({ ...used, shoeAdviceId: "" });
    expect((await getField(env.DB, "admin", id)).field.shoeAdviceId).toBeNull();
  });

  it("accepts a Field with no English text", async () => {
    const id = await make(used);
    expect((await getField(env.DB, "admin", id)).field.descriptionEn).toBeNull();
  });

  it("refuses a Google Maps link that is not https", async () => {
    const res = await saveField(env.DB, "admin", null, { ...used, mapsUrl: "javascript:alert(1)" });
    expect(res).toEqual({ errors: { mapsUrl: true } });
  });

  it("needs a name and an address, and keeps only the shoe advice, for an away Field", async () => {
    expect(await saveField(env.DB, "admin", null, { ...away, name: "", address: "" })).toEqual({
      errors: { name: true, address: true },
    });
    const id = await make({ ...away, descriptionFr: "ignored", fiveASide: true, mapsUrl: "https://x.test" });
    const { field } = await getField(env.DB, "admin", id);
    expect(field).toMatchObject({
      isUsed: false,
      fiveASide: false,
      descriptionFr: null,
      shoeAdviceId: "crampons",
      mapsUrl: null,
    });
  });

  it("edits an existing Field", async () => {
    const id = await make(used);
    await saveField(env.DB, "admin", id, { ...used, name: "Stade Sud" });
    expect((await getField(env.DB, "admin", id)).field.name).toBe("Stade Sud");
    await expect(saveField(env.DB, "admin", "nope", used)).rejects.toMatchObject({ status: 404 });
  });
});

describe("order of the Fields", () => {
  const names = async (view: View) => (await listFields(env.DB, view)).map((f) => f.name);

  it("puts a new Field last", async () => {
    await make({ ...used, name: "Zèbre" });
    await make({ ...used, name: "Alpha" });
    expect(await names("adherent")).toEqual(["Zèbre", "Alpha"]);
  });

  it("lets an Admin set the order, and every Adherent sees it", async () => {
    const a = await make({ ...used, name: "A" });
    const b = await make({ ...used, name: "B" });
    const c = await make({ ...used, name: "C" });
    await reorderFields(env.DB, "admin", [c, a, b]);
    expect(await names("adherent")).toEqual(["C", "A", "B"]);
    expect(await names("admin")).toEqual(["C", "A", "B"]);
  });

  it("keeps the order of the Adherents' list when an away Field sits between", async () => {
    const a = await make({ ...used, name: "A" });
    const away1 = await make(away);
    const b = await make({ ...used, name: "B" });
    await reorderFields(env.DB, "admin", [b, away1, a]);
    expect(await names("adherent")).toEqual(["B", "A"]);
  });

  it("gives each Field its first photo as cover", async () => {
    const a = await make({ ...used, name: "A" });
    await make({ ...used, name: "B" });
    await addPhoto(env.DB, env.FILES, "admin", a, photo("guide"));
    const { id: first } = (await addPhoto(env.DB, env.FILES, "admin", a, photo("field"))) as { id: string };
    await addPhoto(env.DB, env.FILES, "admin", a, photo("field", "Autre"));
    expect((await listFields(env.DB, "adherent")).map((f) => f.coverId)).toEqual([first, null]);
  });

  it("keeps the order after an edit", async () => {
    const a = await make({ ...used, name: "A" });
    const b = await make({ ...used, name: "B" });
    await reorderFields(env.DB, "admin", [b, a]);
    await saveField(env.DB, "admin", a, { ...used, name: "A2" });
    expect(await names("admin")).toEqual(["B", "A2"]);
  });

  it("lets only Admins set the order", async () => {
    const a = await make({ ...used, name: "A" });
    const b = await make({ ...used, name: "B" });
    for (const view of [null, "visitor", "adherent"] as const) {
      await expect(reorderFields(env.DB, view, [b, a])).rejects.toMatchObject({ status: 403 });
    }
    expect(await names("admin")).toEqual(["A", "B"]);
  });
});

describe("English falls back to French", () => {
  it("shows the French text when the English one is missing", () => {
    expect(localized("en", "Synthétique", null)).toBe("Synthétique");
    expect(localized("en", "Synthétique", "  ")).toBe("Synthétique");
    expect(localized("en", "Synthétique", "Turf")).toBe("Turf");
    expect(localized("fr", "Synthétique", "Turf")).toBe("Synthétique");
  });
});

describe("photos", () => {
  it("returns the shared shoe advice, and no guide or photos when the Field has none", async () => {
    const id = await make(used);
    const page = await getField(env.DB, "adherent", id);
    expect(page.shoeAdvice).toMatchObject({ id: "crampons", nameFr: "Crampons moulés", hasPicture: false });
    expect(page.guide).toEqual([]);
    expect(page.photos).toEqual([]);
  });

  it("keeps the photo guide in order, with captions, apart from the photos of the Field", async () => {
    const id = await make(used);
    await addPhoto(env.DB, env.FILES, "admin", id, photo("guide", "Entrée"));
    await addPhoto(env.DB, env.FILES, "admin", id, photo("guide", "Vestiaires"));
    await addPhoto(env.DB, env.FILES, "admin", id, photo("field", "Terrain"));
    const { guide, photos } = await getField(env.DB, "adherent", id);
    expect(guide.map((p) => p.captionFr)).toEqual(["Entrée", "Vestiaires"]);
    expect(photos.map((p) => p.captionFr)).toEqual(["Terrain"]);
  });

  it("reorders the guide and keeps the order after a delete", async () => {
    const id = await make(used);
    for (const c of ["A", "B", "C"]) await addPhoto(env.DB, env.FILES, "admin", id, photo("guide", c));
    const ids = (await getField(env.DB, "admin", id)).guide.map((p) => p.id);
    await movePhoto(env.DB, "admin", ids[2], "up");
    await movePhoto(env.DB, "admin", ids[0], "down");
    await movePhoto(env.DB, "admin", ids[0], "down");
    expect((await getField(env.DB, "admin", id)).guide.map((p) => p.captionFr)).toEqual(["C", "B", "A"]);
    await deletePhoto(env.DB, env.FILES, "admin", ids[1]);
    expect((await getField(env.DB, "admin", id)).guide.map((p) => p.captionFr)).toEqual(["C", "A"]);
  });

  it("stores the file in R2 and removes it on delete", async () => {
    const id = await make(used);
    const { id: photoId } = (await addPhoto(env.DB, env.FILES, "admin", id, photo())) as { id: string };
    const object = await readPhoto(env.DB, env.FILES, "adherent", photoId);
    expect(object.httpMetadata?.contentType).toBe("image/png");
    expect(new Uint8Array(await object.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    await deletePhoto(env.DB, env.FILES, "admin", photoId);
    expect(await env.FILES.list({ prefix: `fields/${id}/` })).toMatchObject({ objects: [] });
    await expect(readPhoto(env.DB, env.FILES, "adherent", photoId)).rejects.toMatchObject({ status: 404 });
  });

  it("needs a French caption, and takes images only", async () => {
    const id = await make(used);
    expect(await addPhoto(env.DB, env.FILES, "admin", id, photo("guide", " "))).toEqual({ error: "caption" });
    expect(await addPhoto(env.DB, env.FILES, "admin", id, { ...photo(), file: image("a.pdf", "application/pdf") })).toEqual({
      error: "file",
    });
    expect((await getField(env.DB, "admin", id)).guide).toHaveLength(0);
  });

  it("edits captions, French required and English optional", async () => {
    const id = await make(used);
    const { id: photoId } = (await addPhoto(env.DB, env.FILES, "admin", id, photo())) as { id: string };
    expect(await updateCaption(env.DB, "admin", photoId, "", "x")).toEqual({ error: "caption" });
    await updateCaption(env.DB, "admin", photoId, "Porte", "");
    const [p] = (await getField(env.DB, "admin", id)).guide;
    expect(p).toMatchObject({ captionFr: "Porte", captionEn: null });
  });
});

describe("access rules", () => {
  const readers: View[] = ["adherent", "admin"];
  const outsiders: (View | null)[] = ["visitor", null];

  it("lets Adherents and Admins see the Field pages", async () => {
    const id = await make(used);
    for (const view of readers) {
      expect(await listFields(env.DB, view)).toHaveLength(1);
      expect((await getField(env.DB, view, id)).field.name).toBe("Stade Nord");
    }
  });

  it("keeps Field pages from Visitors and signed-out people", async () => {
    const id = await make(used);
    const { id: photoId } = (await addPhoto(env.DB, env.FILES, "admin", id, photo())) as { id: string };
    for (const view of outsiders) {
      await expect(listFields(env.DB, view)).rejects.toMatchObject({ status: 403 });
      await expect(getField(env.DB, view, id)).rejects.toMatchObject({ status: 403 });
      await expect(readPhoto(env.DB, env.FILES, view, photoId)).rejects.toMatchObject({ status: 403 });
    }
  });

  it("lets only Admins create, edit and manage photos", async () => {
    const id = await make(used);
    const { id: photoId } = (await addPhoto(env.DB, env.FILES, "admin", id, photo())) as { id: string };
    for (const view of [...outsiders, "adherent" as const]) {
      const forbidden = { status: 403 };
      await expect(saveField(env.DB, view, null, used)).rejects.toMatchObject(forbidden);
      await expect(saveField(env.DB, view, id, { ...used, name: "Hacked" })).rejects.toMatchObject(forbidden);
      await expect(addPhoto(env.DB, env.FILES, view, id, photo())).rejects.toMatchObject(forbidden);
      await expect(updateCaption(env.DB, view, photoId, "x", "")).rejects.toMatchObject(forbidden);
      await expect(movePhoto(env.DB, view, photoId, "up")).rejects.toMatchObject(forbidden);
      await expect(deletePhoto(env.DB, env.FILES, view, photoId)).rejects.toMatchObject(forbidden);
    }
    const { field, guide } = await getField(env.DB, "admin", id);
    expect(field.name).toBe("Stade Nord");
    expect(guide).toHaveLength(1);
    expect(await db.select().from(fields)).toHaveLength(1);
  });

  it("gives Adherents no page for an away Field, and lists it for nobody", async () => {
    const id = await make(away);
    expect(await listFields(env.DB, "adherent")).toHaveLength(0);
    expect(await listFields(env.DB, "admin")).toHaveLength(0);
    await expect(getField(env.DB, "adherent", id)).rejects.toMatchObject({ status: 404 });
    expect((await getField(env.DB, "admin", id)).field.isUsed).toBe(false);
  });

  it("takes no photo on an away Field", async () => {
    const id = await make(away);
    await expect(addPhoto(env.DB, env.FILES, "admin", id, photo())).rejects.toMatchObject({ status: 404 });
  });
});
