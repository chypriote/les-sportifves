import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { SectionView } from "../app/components/SectionView";
import { addSection, listSections, saveSection } from "../app/sections.server";
import { emptyContent, parseContent, safeUrl } from "../app/sections";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

describe("Strikingly content on a new database", () => {
  it("loads the Public Page sections in the old order, without newsletter or Instagram", async () => {
    const sections = await listSections(env.DB, "public");
    expect(sections.map((s) => s.kind)).toEqual([
      "hero", "video", "blocks", "blocks", "buttons", "text", "blocks", "press", "faq", "contact_form",
    ]);
    expect(sections.map((s) => s.position)).toEqual(sections.map((_, i) => i));
    const text = JSON.stringify(sections).toLowerCase();
    expect(text).not.toContain("newsletter");
    expect(text).not.toContain("instagram");
    expect(sections[0].content.title.fr).toBe("Parce que l'égalité s'apprend en pratiquant !");
    expect(sections[7].content.items).toHaveLength(14);
    expect(sections[8].content.items).toHaveLength(4);
  });

  it("ends the Public Page with the contact form", async () => {
    const sections = await listSections(env.DB, "public");
    expect(sections.at(-1)?.kind).toBe("contact_form");
  });

  it("loads rules, insurance, volunteers and statutes on the Adherent Page, with no calendar links or form", async () => {
    const sections = await listSections(env.DB, "adherent");
    const titles = sections.map((s) => s.content.title.fr);
    for (const word of ["règlement", "assurance", "référents", "statuts"]) {
      expect(titles.some((t) => t.toLowerCase().includes(word))).toBe(true);
    }
    expect(sections.some((s) => s.kind === "contact_form")).toBe(false);
    expect(JSON.stringify(sections).toLowerCase()).not.toContain("calendrier");
    expect(sections.find((s) => s.content.title.fr === "Le règlement")?.content.items).toHaveLength(5);
  });

  it("keeps join buttons with a link an Admin edits by hand", async () => {
    const sections = await listSections(env.DB, "public");
    const buttons = sections.filter((s) => s.content.buttons.length > 0);
    expect(buttons).toHaveLength(2);
    for (const s of buttons) {
      expect(safeUrl(s.content.buttons[0].url)).toBe(true);
      const form = new FormData();
      form.set("buttonLabelFr0", "Je veux m'inscrire !");
      form.set("buttonUrl0", "https://www.helloasso.com/associations/x/adhesions/y");
      const parsed = parseContent("buttons", form, s.content);
      expect(parsed).toHaveProperty("content");
    }
  });

  it("renders every loaded Section", async () => {
    for (const page of ["public", "adherent"] as const) {
      for (const s of await listSections(env.DB, page)) {
        expect(() => renderToString(<SectionView section={s} lang="fr" />)).not.toThrow();
      }
    }
  });

  it("can be edited by an Admin", async () => {
    const [first] = await listSections(env.DB, "public");
    await saveSection(env.DB, first.id, { ...emptyContent(), title: { fr: "Autre", en: "" } });
    expect((await listSections(env.DB, "public"))[0].content.title.fr).toBe("Autre");
  });

  it("does not load twice nor over a page that already has Sections", async () => {
    await env.DB.exec("DELETE FROM sections WHERE page = 'adherent'");
    await addSection(env.DB, "adherent", "text");
    const migration = (env.TEST_MIGRATIONS as { name: string; queries: string[] }[]).find((m) => m.name.includes("strikingly_content"))!;
    for (const q of migration.queries) await env.DB.exec(q.replace("--> statement-breakpoint", "").replaceAll("\n", " "));
    expect(await listSections(env.DB, "adherent")).toHaveLength(1);
    expect(await listSections(env.DB, "public")).toHaveLength(10);
  });
});
