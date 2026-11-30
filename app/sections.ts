import type { Lang } from "./i18n";

// "header" holds the links shown at the top of every page: only its buttons are used.
export const PAGES = ["public", "adherent", "header"] as const;
export type Page = (typeof PAGES)[number];
export const KINDS = ["hero", "text", "text_image", "buttons", "blocks", "press", "faq", "video", "contact_form"] as const;
export type Kind = (typeof KINDS)[number];

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type Localized = { fr: string; en: string };
// A join button has no link of its own: it points to the HelloAsso membership form of the current Season.
export type ButtonContent = { label: Localized; url: string; join?: boolean };
// Icons drawn in the app; a block that has one shows it instead of its image.
export const ICONS = ["venus", "mars", "team", "player"] as const;
export type Icon = (typeof ICONS)[number];

// One block, press quote or FAQ entry. title is the block title, the outlet or the question; text the body, the quote or the answer.
export type Item = { title: Localized; text: Localized; url: string; image: string | null; icon?: Icon };
// items and video are absent from Sections saved before these kinds existed.
export type Content = {
  title: Localized;
  text: Localized;
  image: string | null;
  buttons: ButtonContent[];
  items?: Item[];
  video?: string;
  // hero only: the point of the photo kept in view when it is cropped, in percent.
  focus?: { x: number; y: number };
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

export function joinFormUrl(organization: string | undefined, slug: string | null): string | null {
  return organization && slug ? `https://www.helloasso.com/associations/${organization}/adhesions/${encodeURIComponent(slug)}` : null;
}

// Join buttons take the current form's link; with no form set they are left out.
export function withJoinLinks(section: Section, url: string | null): Section {
  const buttons = section.content.buttons.flatMap((b) => (b.join ? (url ? [{ ...b, url }] : []) : [b]));
  return { ...section, content: { ...section.content, buttons } };
}

// The look of a Section on the homepage, which the Section's kind alone does not tell: the three blocks Sections are, in order, the principles, the sports and the events.
export type Variant = "principles" | "sports" | "events" | "join" | "discount";
const BLOCKS_VARIANTS: Variant[] = ["principles", "sports", "events"];

export function homeVariants(sections: Section[]): (Variant | undefined)[] {
  let blocks = 0;
  return sections.map((s) => {
    if (s.kind === "blocks") return BLOCKS_VARIANTS[blocks++];
    if (s.kind === "buttons") return "join";
    if (s.kind === "text") return "discount";
    return undefined;
  });
}

// The "reduced fee" text: an intro, then one "N. case : proof" line per case.
export function parseDiscount(text: string): { intro: string; email: string | null; rows: [string, string][] } {
  const rows: [string, string][] = [];
  const intro: string[] = [];
  for (const line of text.split("\n")) {
    const match = line.match(/^\d+\.\s*([^:]+?)\s*:\s*(.+)$/);
    if (match) rows.push([match[1], match[2]]);
    else if (line.trim()) intro.push(line.trim());
  }
  const joined = intro.join("\n");
  return { intro: joined, email: joined.match(/[^@\s]+@[^@\s]+\.[^@\s]+/)?.[0] ?? null, rows };
}

export function isPage(value: unknown): value is Page {
  return PAGES.includes(value as Page);
}

export function isKind(value: unknown): value is Kind {
  return KINDS.includes(value as Kind);
}

// Adherent Page: signed-in Adherents (Admins included). Public Page and header: everyone.
export function canSee(page: Page, view: "visitor" | "adherent" | "admin" | null): boolean {
  return page !== "adherent" || view === "adherent" || view === "admin";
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

function readButtons(form: FormData, str: (name: string) => string): { buttons: ButtonContent[] } | { error: string } {
  const buttons: ButtonContent[] = [];
  for (let i = 0; form.has(`buttonLabelFr${i}`); i++) {
    const label = { fr: str(`buttonLabelFr${i}`), en: str(`buttonLabelEn${i}`) };
    const join = form.get(`buttonJoin${i}`) === "on";
    const url = join ? "" : str(`buttonUrl${i}`);
    if (!label.fr && !label.en && !url) continue;
    if (!label.fr) return { error: "buttonLabelFr" };
    if (!join && !safeUrl(url)) return { error: "buttonUrl" };
    buttons.push(join ? { label, url, join } : { label, url });
  }
  return { buttons };
}

// True when any English text of the Section is filled. Without it the site shows the French.
export function hasEnglish(content: Content): boolean {
  const texts = [content.title, content.text, ...content.buttons.map((b) => b.label), ...(content.items ?? []).flatMap((i) => [i.title, i.text])];
  return texts.some((text) => text.en.trim() !== "");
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
    if (form.has("focusX") && form.has("focusY")) {
      const percent = (name: string) => Math.min(100, Math.max(0, Math.round(Number(str(name))) || 0));
      content.focus = { x: percent("focusX"), y: percent("focusY") };
    }
    // A hero has at most one button, and none is fine.
    const button = readButtons(form, str);
    if ("error" in button) return button;
    content.buttons = button.buttons.slice(0, 1);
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
      const icon = str(`itemIcon${i}`);
      if (kind === "blocks" && ICONS.includes(icon as Icon)) item.icon = icon as Icon;
      content.items.push(item);
    }
    if (content.items.length === 0) return { error: "items" };
  } else {
    const read = readButtons(form, str);
    if ("error" in read) return read;
    content.buttons = read.buttons;
    if (content.buttons.length === 0) return { error: "buttons" };
  }
  return { content };
}
