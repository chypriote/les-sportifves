import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { SectionView } from "../app/components/SectionView";
import {
  addSection,
  checkImage,
  getSection,
  listSections,
  moveSection,
  reorderSections,
  removeSection,
  saveSection,
  storeImage,
} from "../app/sections.server";
import { canSee, emptyContent, hasEnglish, parseContent, pick, safeUrl, type Content } from "../app/sections";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.exec("DELETE FROM sections");
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("who sees which page", () => {
  it("shows the Public Page to every Visitor and the Adherent Page to signed-in Adherents only", () => {
    for (const view of [null, "visitor", "adherent", "admin"] as const) expect(canSee("public", view)).toBe(true);
    expect(canSee("adherent", null)).toBe(false);
    expect(canSee("adherent", "visitor")).toBe(false);
    expect(canSee("adherent", "adherent")).toBe(true);
    expect(canSee("adherent", "admin")).toBe(true);
  });
});

describe("adding, moving and removing Sections", () => {
  it("adds Sections at the end of their own page", async () => {
    const a = await addSection(env.DB, "public", "hero");
    const b = await addSection(env.DB, "public", "text");
    await addSection(env.DB, "adherent", "buttons");
    expect((await listSections(env.DB, "public")).map((s) => s.id)).toEqual([a, b]);
    expect(await listSections(env.DB, "adherent")).toHaveLength(1);
  });

  it("moves a Section up and down, and stops at the ends", async () => {
    const [a, b, c] = [
      await addSection(env.DB, "public", "hero"),
      await addSection(env.DB, "public", "text"),
      await addSection(env.DB, "public", "buttons"),
    ];
    const order = async () => (await listSections(env.DB, "public")).map((s) => s.id);
    await moveSection(env.DB, c, "up");
    expect(await order()).toEqual([a, c, b]);
    await moveSection(env.DB, a, "down");
    expect(await order()).toEqual([c, a, b]);
    await moveSection(env.DB, c, "up");
    await moveSection(env.DB, b, "down");
    expect(await order()).toEqual([c, a, b]);
  });

  it("removes a Section and still adds after it", async () => {
    const a = await addSection(env.DB, "public", "hero");
    const b = await addSection(env.DB, "public", "text");
    await removeSection(env.DB, a);
    const c = await addSection(env.DB, "public", "text");
    expect((await listSections(env.DB, "public")).map((s) => s.id)).toEqual([b, c]);
  });

  it("saves the content of a Section", async () => {
    const id = await addSection(env.DB, "public", "text");
    const content: Content = { ...emptyContent(), text: { fr: "Bonjour", en: "Hello" } };
    await saveSection(env.DB, id, content);
    expect((await getSection(env.DB, id))?.content).toEqual(content);
  });
});

describe("editing the four kinds", () => {
  const none = emptyContent();

  it("reads title, text and button labels in both languages", () => {
    const hero = parseContent("hero", form({ titleFr: "Salut", titleEn: "Hi", textFr: "Sous-titre" }), none);
    expect(hero).toEqual({ content: { ...none, title: { fr: "Salut", en: "Hi" }, text: { fr: "Sous-titre", en: "" } } });
    const buttons = parseContent(
      "buttons",
      form({ buttonLabelFr0: "Rejoindre", buttonLabelEn0: "Join", buttonUrl0: "https://example.org", buttonLabelFr1: "", buttonLabelEn1: "", buttonUrl1: "" }),
      none,
    );
    expect(buttons).toEqual({ content: { ...none, buttons: [{ label: { fr: "Rejoindre", en: "Join" }, url: "https://example.org" }] } });
  });

  it("keeps the stored image when the form carries no new one", () => {
    const result = parseContent("text_image", form({ textFr: "x" }), { ...none, image: "sections/abc" });
    expect(result).toMatchObject({ content: { image: "sections/abc" } });
  });

  it("requires French and never English", () => {
    expect(parseContent("hero", form({ titleEn: "Hi" }), none)).toEqual({ error: "titleFr" });
    expect(parseContent("hero", form({ titleFr: "Salut", focusX: "20", focusY: "250" }), none)).toMatchObject({
      content: { focus: { x: 20, y: 100 } },
    });
    expect(parseContent("text", form({ titleFr: "T", textEn: "Only English" }), none)).toEqual({ error: "textFr" });
    expect(parseContent("text", form({ textFr: "Seulement" }), none)).toHaveProperty("content");
    expect(parseContent("buttons", form({ buttonLabelFr0: "", buttonLabelEn0: "Join", buttonUrl0: "/x" }), none)).toEqual({
      error: "buttonLabelFr",
    });
    expect(parseContent("buttons", form({}), none)).toEqual({ error: "buttons" });
  });

  it("refuses unsafe button links", () => {
    expect(safeUrl("https://a.fr")).toBe(true);
    expect(safeUrl("mailto:a@b.fr")).toBe(true);
    expect(safeUrl("/adherent")).toBe(true);
    expect(safeUrl("javascript:alert(1)")).toBe(false);
    expect(safeUrl("//evil.example")).toBe(false);
    expect(safeUrl("")).toBe(false);
    expect(parseContent("buttons", form({ buttonLabelFr0: "Go", buttonUrl0: "javascript:alert(1)" }), none)).toEqual({
      error: "buttonUrl",
    });
  });
});

describe("images", () => {
  it("are stored in the file storage and read back", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });
    expect(checkImage(file)).toBeNull();
    const key = await storeImage(env.FILES, file);
    const object = await env.FILES.get(key);
    expect(object?.httpMetadata?.contentType).toBe("image/png");
    expect(new Uint8Array(await object!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("must be pictures of at most 5 MB, and not SVG", () => {
    expect(checkImage(new File(["x"], "a.txt", { type: "text/plain" }))).toBe("imageType");
    expect(checkImage(new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))).toBe("imageType");
    expect(checkImage(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "a.png", { type: "image/png" }))).toBe("imageSize");
  });
});

describe("showing a Section", () => {
  const content: Content = {
    title: { fr: "Titre", en: "Title" },
    text: { fr: "Texte français", en: "" },
    image: "sections/abc",
    buttons: [{ label: { fr: "Rejoindre", en: "Join" }, url: "https://example.org" }],
  };
  const section = (kind: "hero" | "text" | "text_image" | "buttons") => ({ id: "s", page: "public" as const, position: 0, kind, content });

  it("falls back to French when the English text is missing", () => {
    expect(pick("en", content.text)).toBe("Texte français");
    expect(pick("en", content.title)).toBe("Title");
    expect(pick("fr", content.title)).toBe("Titre");
  });

  it("shows each kind in the page language", () => {
    const hero = renderToString(<SectionView section={section("hero")} lang="en" />);
    expect(hero).toContain("Title");
    expect(hero).toContain("Texte français");
    expect(hero).toContain('src="/section-images/sections/abc"');
    const text = renderToString(<SectionView section={section("text")} lang="fr" />);
    expect(text).toContain("Titre");
    expect(text).not.toContain("<img");
    expect(renderToString(<SectionView section={section("text_image")} lang="fr" />)).toContain("<img");
    const buttons = renderToString(<SectionView section={section("buttons")} lang="en" />);
    expect(buttons).toMatch(/<a[^>]*href="https:\/\/example.org"[^>]*>Join<\/a>/);
  });

  it("loads no analytics and no cookie banner", () => {
    const html = renderToString(<SectionView section={section("hero")} lang="fr" />);
    expect(html).not.toMatch(/<script|cookie/i);
  });
});

describe("Section editor", () => {
  it("reorders the Sections of a page and ignores other pages", async () => {
    const [a, b, c] = [
      await addSection(env.DB, "public", "hero"),
      await addSection(env.DB, "public", "text"),
      await addSection(env.DB, "public", "buttons"),
    ];
    const other = await addSection(env.DB, "adherent", "text");
    await reorderSections(env.DB, "public", [c, a, other]);
    expect((await listSections(env.DB, "public")).map((s) => s.id)).toEqual([c, a, b]);
    expect((await listSections(env.DB, "adherent")).map((s) => s.id)).toEqual([other]);
  });

  it("adds a Section with its content", async () => {
    const content: Content = { ...emptyContent(), title: { fr: "Salut", en: "" } };
    const id = await addSection(env.DB, "public", "text", content);
    expect((await getSection(env.DB, id))?.content.title.fr).toBe("Salut");
  });

  it("tells whether the English text is filled", () => {
    const content = emptyContent();
    expect(hasEnglish(content)).toBe(false);
    expect(hasEnglish({ ...content, title: { fr: "a", en: " " } })).toBe(false);
    expect(hasEnglish({ ...content, items: [{ title: { fr: "a", en: "b" }, text: { fr: "", en: "" }, url: "", image: null }] })).toBe(true);
  });

  it("reads an optional single button on a hero", () => {
    const none = emptyContent();
    const hero = parseContent(
      "hero",
      form({ titleFr: "Salut", buttonLabelFr0: "Adhérer", buttonJoin0: "on", buttonLabelFr1: "Autre", buttonUrl1: "/x" }),
      none,
    );
    expect(hero).toMatchObject({ content: { buttons: [{ label: { fr: "Adhérer", en: "" }, join: true }] } });
    expect(parseContent("hero", form({ titleFr: "Salut" }), none)).toMatchObject({ content: { buttons: [] } });
  });
});
