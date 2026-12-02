import { env } from "cloudflare:workers";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionView } from "../app/components/SectionView";
import { addSection, getSection, readImage, listSections, moveSection, removeSection, saveSection } from "../app/sections.server";
import { emptyContent, imagesOf, itemRows, parseContent, videoId, type Content, type Kind } from "../app/sections";
import { resetDb } from "./harness";

beforeEach(async () => {
  await resetDb();
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const none = emptyContent();

describe("the four more kinds are added, edited, moved and removed", () => {
  const kinds = ["blocks", "press", "faq", "video"] as const;

  it("adds each kind on both pages, saves its content, moves it and removes it", async () => {
    for (const page of ["public", "adherent"] as const) {
      const ids: string[] = [];
      for (const kind of kinds) ids.push(await addSection(env.DB, page, kind));
      expect((await listSections(env.DB, page)).map((s) => s.kind)).toEqual([...kinds]);

      const content: Content = {
        ...emptyContent(),
        title: { fr: "Titre", en: "" },
        items: [{ title: { fr: "Q", en: "" }, text: { fr: "R", en: "" }, url: "", image: null }],
        video: "https://youtu.be/abcdefghijk",
      };
      await saveSection(env.DB, ids[2], content);
      expect((await getSection(env.DB, ids[2]))?.content).toEqual(content);

      await moveSection(env.DB, ids[3], "up");
      expect((await listSections(env.DB, page)).map((s) => s.id)).toEqual([ids[0], ids[1], ids[3], ids[2]]);
      await removeSection(env.DB, ids[1]);
      expect(await listSections(env.DB, page)).toHaveLength(3);
    }
  });

  it("reads a Section saved before items existed", async () => {
    const id = await addSection(env.DB, "public", "hero");
    expect((await getSection(env.DB, id))?.content.items ?? []).toEqual([]);
  });
});

describe("editing a blocks list", () => {
  it("reads blocks in both languages and skips empty rows", () => {
    const result = parseContent(
      "blocks",
      form({
        titleFr: "Principes",
        itemTitleFr0: "Féministe",
        itemTitleEn0: "Feminist",
        itemTextFr0: "Une approche",
        itemTitleFr1: "",
        itemTextFr1: "",
      }),
      none,
    );
    expect(result).toEqual({
      content: {
        ...none,
        title: { fr: "Principes", en: "" },
        items: [{ title: { fr: "Féministe", en: "Feminist" }, text: { fr: "Une approche", en: "" }, url: "", image: null }],
      },
    });
  });

  it("keeps a known icon on a block and ignores an unknown one", () => {
    const result = parseContent("blocks", form({ itemTitleFr0: "A", itemIcon0: "mars", itemTitleFr1: "B", itemIcon1: "nope" }), none);
    expect(result).toMatchObject({ content: { items: [{ icon: "mars" }, {}] } });
    expect("content" in result && result.content.items?.[1]).not.toHaveProperty("icon");
  });

  it("requires a French title on every block and at least one block", () => {
    expect(parseContent("blocks", form({ itemTitleEn0: "Only English" }), none)).toEqual({ error: "itemTitleFr" });
    expect(parseContent("blocks", form({}), none)).toEqual({ error: "items" });
  });

  it("keeps an image already stored on the Section and ignores keys that are not", () => {
    const previous: Content = {
      ...none,
      items: [{ title: { fr: "A", en: "" }, text: { fr: "", en: "" }, url: "", image: "sections/mine" }],
    };
    const result = parseContent(
      "blocks",
      form({ itemTitleFr0: "A", itemImageKey0: "sections/mine", itemTitleFr1: "B", itemImageKey1: "sections/other" }),
      previous,
    );
    expect(result).toMatchObject({ content: { items: [{ image: "sections/mine" }, { image: null }] } });
  });

  it("lists the form rows that are not empty, so uploads match the items", () => {
    expect(itemRows(form({ itemTitleFr0: "", itemTitleFr1: "x", itemTitleFr2: "", itemUrl2: "/a" }))).toEqual([1, 2]);
  });

  it("lists every image of a Section", () => {
    const content: Content = {
      ...none,
      image: "sections/a",
      items: [{ title: { fr: "x", en: "" }, text: { fr: "", en: "" }, url: "", image: "sections/b" }],
    };
    expect(imagesOf(content)).toEqual(["sections/a", "sections/b"]);
    expect(imagesOf(none)).toEqual([]);
  });
});

describe("editing press quotes", () => {
  it("holds the outlet, the quote, the link and the logo", () => {
    const result = parseContent(
      "press",
      form({ itemTitleFr0: "Le Parisien", itemTextFr0: "Un bel article", itemUrl0: "https://example.org/a" }),
      none,
    );
    expect(result).toEqual({
      content: {
        ...none,
        items: [{ title: { fr: "Le Parisien", en: "" }, text: { fr: "Un bel article", en: "" }, url: "https://example.org/a", image: null }],
      },
    });
  });

  it("needs the outlet in French and a safe link", () => {
    expect(parseContent("press", form({ itemUrl0: "https://a.fr" }), none)).toEqual({ error: "itemTitleFr" });
    expect(parseContent("press", form({ itemTitleFr0: "So Foot" }), none)).toEqual({ error: "itemUrl" });
    expect(parseContent("press", form({ itemTitleFr0: "So Foot", itemUrl0: "javascript:alert(1)" }), none)).toEqual({
      error: "itemUrl",
    });
  });
});

describe("editing a FAQ", () => {
  it("needs a question and an answer in French; English is optional", () => {
    expect(parseContent("faq", form({ itemTitleFr0: "Pour qui ?" }), none)).toEqual({ error: "itemTextFr" });
    expect(parseContent("faq", form({ itemTextFr0: "Tout le monde" }), none)).toEqual({ error: "itemTitleFr" });
    expect(parseContent("faq", form({ itemTitleEn0: "Who?", itemTextEn0: "Everyone" }), none)).toEqual({ error: "itemTitleFr" });
    expect(parseContent("faq", form({ itemTitleFr0: "Pour qui ?", itemTextFr0: "Tout le monde" }), none)).toHaveProperty("content");
  });
});

describe("editing a video", () => {
  it("accepts YouTube links and nothing else", () => {
    expect(videoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(videoId("https://youtu.be/dQw4w9WgXcQ?t=3")).toBe("dQw4w9WgXcQ");
    expect(videoId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(videoId("https://example.org/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(videoId("javascript:alert(1)")).toBeNull();
    expect(videoId("")).toBeNull();
    expect(parseContent("video", form({ video: "https://example.org/x" }), none)).toEqual({ error: "video" });
    expect(parseContent("video", form({ titleFr: "Notre esprit", video: " https://youtu.be/dQw4w9WgXcQ " }), none)).toEqual({
      content: { ...none, title: { fr: "Notre esprit", en: "" }, video: "https://youtu.be/dQw4w9WgXcQ" },
    });
  });
});

describe("showing the four kinds", () => {
  const item = (fr: string, en = "") => ({ title: { fr, en: en && en + " T" }, text: { fr: fr + " texte", en }, url: "", image: null });
  const show = (kind: Kind, content: Partial<Content>, lang: "fr" | "en" = "fr") =>
    renderToString(
      <SectionView section={{ id: "s", page: "public", position: 0, kind, content: { ...none, ...content } }} lang={lang} />,
    );

  it("shows blocks with their logo-less text, in the page language, falling back to French", () => {
    const html = show("blocks", { title: { fr: "Principes", en: "" }, items: [item("Un", "One"), item("Deux")] }, "en");
    expect(html).toContain("Principes");
    expect(html).toContain("One T");
    expect(html).toContain("Deux texte");
  });

  it("shows press quotes as outside links with their logo", () => {
    const html = show("press", {
      items: [{ title: { fr: "So Foot", en: "" }, text: { fr: "Bravo", en: "" }, url: "https://sofoot.com/a", image: "sections/logo" }],
    });
    expect(html).toMatch(/<a[^>]*href="https:\/\/sofoot.com\/a"/);
    expect(html).toContain('src="/section-images/sections/logo"');
    expect(html).toContain("So Foot");
    expect(html).toContain("Bravo");
  });

  it("shows a FAQ as questions with answers", () => {
    const html = show("faq", { items: [item("Pour qui ?")] });
    expect(html).toContain("<summary>Pour qui ?</summary>");
    expect(html).toContain("Pour qui ? texte");
  });

  it("embeds a video without cookies, and nothing when the link is bad", () => {
    const html = show("video", { title: { fr: "Notre esprit", en: "" }, video: "https://youtu.be/dQw4w9WgXcQ" });
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(html).toContain('title="Notre esprit"');
    expect(show("video", { video: "https://evil.example/x" })).not.toContain("<iframe");
  });
});

describe("readImage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes the chosen file before the address", async () => {
    const form = new FormData();
    form.set("image", new File(["x"], "a.png", { type: "image/png" }));
    form.set("imageUrl", "https://example.org/b.png");
    expect(await readImage(form, "image")).toMatchObject({ name: "a.png" });
  });

  it("downloads the picture at the address", async () => {
    vi.stubGlobal("fetch", async () => new Response("x", { headers: { "content-type": "image/png" } }));
    const form = new FormData();
    form.set("imageUrl", "https://example.org/b.png");
    expect(await readImage(form, "image")).toMatchObject({ type: "image/png" });
  });

  it("refuses an address that is not an image or not http", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { headers: { "content-type": "text/html" } }));
    const page = new FormData();
    page.set("imageUrl", "https://example.org/");
    expect(await readImage(page, "image")).toBe("imageType");
    const local = new FormData();
    local.set("imageUrl", "file:///etc/passwd");
    expect(await readImage(local, "image")).toBe("imageUrl");
  });

  it("returns null when the field is empty", async () => {
    expect(await readImage(new FormData(), "image")).toBeNull();
  });
});
