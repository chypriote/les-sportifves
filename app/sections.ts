import type { Lang } from "./i18n";

export const PAGES = ["public", "adherent"] as const;
export type Page = (typeof PAGES)[number];
export const KINDS = ["hero", "text", "text_image", "buttons", "blocks", "press", "faq", "video", "contact_form"] as const;
export type Kind = (typeof KINDS)[number];

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type Localized = { fr: string; en: string };
export type ButtonContent = { label: Localized; url: string };
// One block, press quote or FAQ entry. title is the block title, the outlet or the question; text the body, the quote or the answer.
export type Item = { title: Localized; text: Localized; url: string; image: string | null };
// items and video are absent from Sections saved before these kinds existed.
export type Content = {
  title: Localized;
  text: Localized;
  image: string | null;
  buttons: ButtonContent[];
  items?: Item[];
  video?: string;
  // contact_form only: where the messages go.
  recipient?: string;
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

// The address that receives the messages stays on the server.
export function publicSection(section: Section): Section {
  const content = { ...section.content };
  delete content.recipient;
  return { ...section, content };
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

export function videoId(url: string): string | null {
  const match = url
    .trim()
    .match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/)|youtu\.be\/)([\w-]{11})(?:[&?#\/]|$)/);
  return match ? match[1] : null;
}

export function imagesOf(content: Content): string[] {
  return [content.image, ...(content.items ?? []).map((item) => item.image)].filter((key): key is string => !!key);
}

const ITEM_FIELDS = ["itemTitleFr", "itemTitleEn", "itemTextFr", "itemTextEn", "itemUrl", "itemImageKey"];

// Indexes of the item rows of the edit form that are not empty. An uploaded file counts as filled.
export function itemRows(form: FormData): number[] {
  const rows: number[] = [];
  for (let i = 0; [...ITEM_FIELDS, "itemImage"].some((name) => form.has(`${name}${i}`)); i++) {
    const upload = form.get(`itemImage${i}`);
    const filled =
      ITEM_FIELDS.some((name) => String(form.get(`${name}${i}`) ?? "").trim()) || (upload instanceof File && upload.size > 0);
    if (filled) rows.push(i);
  }
  return rows;
}

export type ParseResult = { content: Content } | { error: string };

// Reads the edit form of a Section. French is required where a text is; English never is.
export function parseContent(kind: Kind, form: FormData, previous: Content): ParseResult {
  const str = (name: string) => String(form.get(name) ?? "").trim();
  const loc = (name: string, row = ""): Localized => ({ fr: str(`${name}Fr${row}`), en: str(`${name}En${row}`) });
  const content: Content = { ...emptyContent(), image: previous.image };
  if (kind === "hero") {
    content.title = loc("title");
    content.text = loc("text");
    if (!content.title.fr) return { error: "titleFr" };
  } else if (kind === "text" || kind === "text_image") {
    content.title = loc("title");
    content.text = loc("text");
    if (!content.text.fr) return { error: "textFr" };
  } else if (kind === "contact_form") {
    content.title = loc("title");
    content.text = loc("text");
    content.recipient = str("recipient");
    if (!EMAIL.test(content.recipient)) return { error: "recipient" };
  } else if (kind === "video") {
    content.title = loc("title");
    content.video = str("video");
    if (!videoId(content.video)) return { error: "video" };
  } else if (kind === "blocks" || kind === "press" || kind === "faq") {
    content.title = loc("title");
    const kept = new Set(imagesOf(previous));
    content.items = [];
    for (const i of itemRows(form)) {
      const item: Item = { title: loc("itemTitle", String(i)), text: loc("itemText", String(i)), url: str(`itemUrl${i}`), image: null };
      if (!item.title.fr) return { error: "itemTitleFr" };
      if (kind === "faq" && !item.text.fr) return { error: "itemTextFr" };
      if (kind === "press" && !safeUrl(item.url)) return { error: "itemUrl" };
      if (kind !== "press") item.url = "";
      if (kind !== "faq") {
        const key = str(`itemImageKey${i}`);
        if (kept.has(key)) item.image = key;
      }
      content.items.push(item);
    }
    if (content.items.length === 0) return { error: "items" };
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
