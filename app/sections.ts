import type { Lang } from "./i18n";

export const PAGES = ["public", "adherent"] as const;
export type Page = (typeof PAGES)[number];
export const KINDS = ["hero", "text", "text_image", "buttons"] as const;
export type Kind = (typeof KINDS)[number];

export type Localized = { fr: string; en: string };
export type ButtonContent = { label: Localized; url: string };
export type Content = {
  title: Localized;
  text: Localized;
  image: string | null;
  buttons: ButtonContent[];
};
export type Section = { id: string; page: Page; position: number; kind: Kind; content: Content };

export const emptyContent = (): Content => ({
  title: { fr: "", en: "" },
  text: { fr: "", en: "" },
  image: null,
  buttons: [],
});

// A missing English text shows the French one.
export function pick(lang: Lang, text: Localized): string {
  return (lang === "en" && text.en.trim()) || text.fr;
}

export function isPage(value: unknown): value is Page {
  return PAGES.includes(value as Page);
}

export function isKind(value: unknown): value is Kind {
  return KINDS.includes(value as Kind);
}

// Adherent Page: signed-in Adherents (Admins included). Public Page: everyone.
export function canSee(page: Page, view: "visitor" | "adherent" | "admin" | null): boolean {
  return page === "public" || view === "adherent" || view === "admin";
}

export function safeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(url);
}

export type ParseResult = { content: Content } | { error: string };

// Reads the edit form of a Section. French is required where a text is; English never is.
export function parseContent(kind: Kind, form: FormData, previous: Content): ParseResult {
  const str = (name: string) => String(form.get(name) ?? "").trim();
  const loc = (name: string): Localized => ({ fr: str(`${name}Fr`), en: str(`${name}En`) });
  const content: Content = { ...emptyContent(), image: previous.image };
  if (kind === "hero") {
    content.title = loc("title");
    content.text = loc("text");
    if (!content.title.fr) return { error: "titleFr" };
  } else if (kind === "text" || kind === "text_image") {
    content.title = loc("title");
    content.text = loc("text");
    if (!content.text.fr) return { error: "textFr" };
  } else {
    for (let i = 0; form.has(`buttonLabelFr${i}`); i++) {
      const label = { fr: str(`buttonLabelFr${i}`), en: str(`buttonLabelEn${i}`) };
      const url = str(`buttonUrl${i}`);
      if (!label.fr && !label.en && !url) continue;
      if (!label.fr) return { error: "buttonLabelFr" };
      if (!safeUrl(url)) return { error: "buttonUrl" };
      content.buttons.push({ label, url });
    }
    if (content.buttons.length === 0) return { error: "buttons" };
  }
  return { content };
}
