import { env } from "cloudflare:workers";
import { useEffect, useState, type DragEvent } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { Tabs } from "../components/Tabs";
import { useT } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import {
  emptyContent,
  hasEnglish,
  ICONS,
  imagesOf,
  isKind,
  isPage,
  itemRows,
  KINDS,
  parseContent,
  type Content,
  type Kind,
  type Page,
  type Section,
} from "../sections";
import {
  addSection,
  checkImage,
  getSection,
  listSections,
  moveSection,
  removeSection,
  reorderSections,
  saveSection,
  storeImage,
} from "../sections.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-sections";
import { dispatch } from "../action";

async function admin(request: Request, page: unknown): Promise<Page> {
  if (!isPage(page)) throw new Response("Not found", { status: 404 });
  await requireRight(request, "admin");
  return page;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await admin(request, params.page);
  return { page, sections: await listSections(env.DB, page) };
}

// Stores the pictures of the form. The k-th kept form row became the k-th item.
async function storeUploads(kind: Kind, form: FormData, content: Content): Promise<string | null> {
  const upload = form.get("image");
  if (upload instanceof File && upload.size > 0 && (kind === "hero" || kind === "text_image")) {
    const error = checkImage(upload);
    if (error) return error;
    content.image = await storeImage(env.FILES, upload);
  }
  if (kind === "blocks" || kind === "press") {
    const uploads = new Map<number, File>();
    for (const [k, row] of itemRows(form).entries()) {
      const file = form.get(`itemImage${row}`);
      if (file instanceof File && file.size > 0) uploads.set(k, file);
    }
    for (const file of uploads.values()) {
      const error = checkImage(file);
      if (error) return error;
    }
    for (const [k, file] of uploads) content.items![k].image = await storeImage(env.FILES, file);
  }
  return null;
}

export async function action({ request, params }: Route.ActionArgs): Promise<Result> {
  const page = await admin(request, params.page);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const failed = await dispatch(form, {
    add: async () => {
      const kind = form.get("kind");
      if (!isKind(kind)) return null;
      const parsed = parseContent(kind, form, emptyContent());
      if ("error" in parsed) return parsed.error;
      const error = await storeUploads(kind, form, parsed.content);
      if (error) return error;
      await addSection(env.DB, page, kind, parsed.content);
      return null;
    },
    reorder: async () => {
      await reorderSections(env.DB, page, form.getAll("id").map(String));
      return null;
    },
    move: async () => {
      await moveSection(env.DB, id, form.get("direction") === "up" ? "up" : "down");
      return null;
    },
    remove: async () => {
      const section = await getSection(env.DB, id);
      await removeSection(env.DB, id);
      if (section) await Promise.all(imagesOf(section.content).map((key) => env.FILES.delete(key)));
      return null;
    },
    save: async () => {
      const section = await getSection(env.DB, id);
      if (!section) return null;
      const parsed = parseContent(section.kind, form, section.content);
      if ("error" in parsed) return parsed.error;
      const error = await storeUploads(section.kind, form, parsed.content);
      if (error) return error;
      await saveSection(env.DB, id, parsed.content);
      const stillUsed = new Set(imagesOf(parsed.content));
      await Promise.all(imagesOf(section.content).filter((key) => !stillUsed.has(key)).map((key) => env.FILES.delete(key)));
      return null;
    },
  });
  return { id, error: failed };
}

type Result = { id: string; error: string | null };

// The form of a Section, French and English side by side as two tabs. Both stay in the page so both are sent.
function SectionForm({ section, adding, onClose }: { section: Section; adding: boolean; onClose: () => void }) {
  const t = useT();
  const fetcher = useFetcher<Result>();
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [confirming, setConfirming] = useState(false);
  const { content, kind } = section;
  const error = fetcher.data?.error ?? null;
  const saved = fetcher.state === "idle" && fetcher.data && !fetcher.data.error;
  useEffect(() => {
    if (saved) onClose();
  }, [saved, onClose]);
  const hidden = (intent: string) => (
    <>
      <input type="hidden" name="id" value={section.id} />
      <input type="hidden" name="intent" value={intent} />
      {adding && <input type="hidden" name="kind" value={kind} />}
    </>
  );
  const field = (label: MessageKey, name: string, value: string, multiline = false) => (
    <p>
      <label>
        {t(label)}
        <br />
        {multiline ? <textarea name={name} defaultValue={value} rows={4} /> : <input name={name} defaultValue={value} />}
      </label>
    </p>
  );
  const fr = (children: React.ReactNode) => <div data-lang="fr">{children}</div>;
  const en = (children: React.ReactNode) => <div data-lang="en">{children}</div>;
  const items = [...(content.items ?? []), { title: { fr: "", en: "" }, text: { fr: "", en: "" }, url: "", image: null }];
  const buttons =
    kind === "hero"
      ? [content.buttons[0] ?? { label: { fr: "", en: "" }, url: "" }]
      : [...content.buttons, { label: { fr: "", en: "" }, url: "" }];
  return (
    <div className="section-form">
      <fetcher.Form method="post" encType="multipart/form-data" className="editor" data-lang={lang}>
        {hidden(adding ? "add" : "save")}
        <div className="lang-tabs" role="tablist">
          {(["fr", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              role="tab"
              className="secondary"
              aria-selected={lang === code}
              onClick={() => setLang(code)}
            >
              {t(`admin.lang.${code}`)}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="form-error">{t(`admin.error.${error}` as MessageKey)}</p>}
        {kind !== "buttons" && (
          <>
            {fr(field("admin.title.fr", "titleFr", content.title.fr))}
            {en(field("admin.title.en", "titleEn", content.title.en))}
          </>
        )}
        {(kind === "hero" || kind === "text" || kind === "text_image" || kind === "contact_form") && (
          <>
            {fr(field("admin.text.fr", "textFr", content.text.fr, true))}
            {en(field("admin.text.en", "textEn", content.text.en, true))}
          </>
        )}
        {kind === "contact_form" && field("admin.recipient", "recipient", content.recipient ?? "")}
        {kind === "video" && field("admin.video", "video", content.video ?? "")}
        {(kind === "blocks" || kind === "press" || kind === "faq") &&
          items.map((item, i) => (
            <fieldset key={i}>
              <legend>{t(`admin.item.${kind}` as MessageKey).replace("{n}", String(i + 1))}</legend>
              {fr(
                <>
                  {field("admin.item.titleFr", `itemTitleFr${i}`, item.title.fr)}
                  {field("admin.item.textFr", `itemTextFr${i}`, item.text.fr, true)}
                </>,
              )}
              {en(
                <>
                  {field("admin.item.titleEn", `itemTitleEn${i}`, item.title.en)}
                  {field("admin.item.textEn", `itemTextEn${i}`, item.text.en, true)}
                </>,
              )}
              {kind === "press" && field("admin.button.url", `itemUrl${i}`, item.url)}
              {kind === "blocks" && (
                <p>
                  <label>
                    {t("admin.item.icon")}
                    <br />
                    <select name={`itemIcon${i}`} defaultValue={item.icon ?? ""}>
                      <option value="">{t("admin.icon.none")}</option>
                      {ICONS.map((icon) => (
                        <option key={icon} value={icon}>
                          {t(`admin.icon.${icon}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                </p>
              )}
              {kind !== "faq" && (
                <p>
                  {item.image && (
                    <>
                      <img src={`/section-images/${item.image}`} alt="" width={80} />
                      <input type="hidden" name={`itemImageKey${i}`} value={item.image} />
                    </>
                  )}
                  <label>
                    {t("admin.image")}
                    <br />
                    <input type="file" name={`itemImage${i}`} accept="image/*" />
                  </label>
                </p>
              )}
            </fieldset>
          ))}
        {kind === "hero" && (
          <>
            <p>
              <label>
                {t("admin.focus.x")}
                <br />
                <input type="range" name="focusX" min={0} max={100} defaultValue={content.focus?.x ?? 50} />
              </label>
            </p>
            <p>
              <label>
                {t("admin.focus.y")}
                <br />
                <input type="range" name="focusY" min={0} max={100} defaultValue={content.focus?.y ?? 40} />
              </label>
            </p>
          </>
        )}
        {(kind === "hero" || kind === "text_image") && (
          <p>
            {content.image && <img src={`/section-images/${content.image}`} alt="" width={120} />}
            <label>
              {t("admin.image")}
              <br />
              <input type="file" name="image" accept="image/*" />
            </label>
          </p>
        )}
        {(kind === "buttons" || kind === "hero") &&
          buttons.map((button, i) => (
            <fieldset key={i}>
              <legend>{kind === "hero" ? t("admin.button.hero") : t("admin.button").replace("{n}", String(i + 1))}</legend>
              {fr(field("admin.button.labelFr", `buttonLabelFr${i}`, button.label.fr))}
              {en(field("admin.button.labelEn", `buttonLabelEn${i}`, button.label.en))}
              <p>
                <label>
                  <input type="checkbox" name={`buttonJoin${i}`} defaultChecked={button.join} /> {t("admin.button.join")}
                </label>
              </p>
              {field("admin.button.url", `buttonUrl${i}`, button.url)}
            </fieldset>
          ))}
        <div className="form-actions">
          <button type="submit" disabled={fetcher.state !== "idle"}>
            {t("admin.save")}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            {t("admin.cancel")}
          </button>
          {!adding && !confirming && (
            <button type="button" className="danger" onClick={() => setConfirming(true)}>
              {t("admin.remove")}
            </button>
          )}
        </div>
      </fetcher.Form>
      {confirming && (
        <fetcher.Form method="post" className="confirm" role="alertdialog" aria-label={t("admin.remove.confirm")}>
          {hidden("remove")}
          <span>{t("admin.remove.confirm")}</span>
          <button type="submit" className="danger">
            {t("admin.remove.yes")}
          </button>
          <button type="button" className="secondary" onClick={() => setConfirming(false)}>
            {t("admin.cancel")}
          </button>
        </fetcher.Form>
      )}
    </div>
  );
}

function rowTitle(section: Section): string {
  const { content } = section;
  return content.title.fr || content.items?.[0]?.title.fr || content.buttons[0]?.label.fr || "";
}

export default function AdminSections() {
  const t = useT();
  const { page, sections } = useLoaderData<typeof loader>();
  const fetcher = useFetcher();
  const [open, setOpen] = useState<string | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [adding, setAdding] = useState<Kind | "pick" | null>(null);

  const known = sections.map((s) => s.id);
  const ids = order ? [...order.filter((id) => known.includes(id)), ...known.filter((id) => !order.includes(id))] : known;
  const shown = ids.flatMap((id) => sections.find((s) => s.id === id) ?? []);

  function reorder(next: string[]) {
    setOrder(next);
    fetcher.submit([["intent", "reorder"], ...next.map((id) => ["id", id])], { method: "post" });
  }

  function drop(event: DragEvent, target: string) {
    event.preventDefault();
    if (!dragged || dragged === target) return;
    const next = ids.filter((id) => id !== dragged);
    next.splice(next.indexOf(target) + (ids.indexOf(dragged) < ids.indexOf(target) ? 1 : 0), 0, dragged);
    setDragged(null);
    reorder(next);
  }

  // Keyboard alternative to dragging: arrow keys on the grip.
  function nudge(id: string, step: -1 | 1) {
    const from = ids.indexOf(id);
    const to = from + step;
    if (to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, id);
    reorder(next);
  }

  const tab = (code: Page, label: MessageKey) => ({ to: `/admin/sections/${code}`, label: t(label), active: page === code });
  return (
    <Layout>
      <PitchBanner
        title={t("admin.title")}
        actions={
          <button type="button" className="icon-button" onClick={() => setAdding("pick")}>
            <span aria-hidden="true">+</span> <span className="label">{t("admin.add")}</span>
          </button>
        }
      />
      <Tabs
        label={t("admin.pages")}
        tabs={[tab("public", "admin.page.public"), tab("adherent", "admin.page.adherent"), tab("header", "admin.page.header")]}
      />
      {adding === "pick" && (
        <div className="kind-picker" role="group" aria-label={t("admin.pick")}>
          {KINDS.map((kind) => (
            <button key={kind} type="button" className="secondary" onClick={() => setAdding(kind)}>
              {t(`admin.kind.${kind}`)}
            </button>
          ))}
          <button type="button" className="secondary" onClick={() => setAdding(null)}>
            {t("admin.cancel")}
          </button>
        </div>
      )}
      {adding && adding !== "pick" && (
        <div className="section-row open">
          <p>
            <span className="pill">{t(`admin.kind.${adding}`)}</span>
          </p>
          <SectionForm
            key={adding}
            section={{ id: "new", page, position: 0, kind: adding, content: emptyContent() }}
            adding
            onClose={() => setAdding(null)}
          />
        </div>
      )}
      {shown.length === 0 && !adding && <p>{t("admin.empty")}</p>}
      <ul className="section-list">
        {shown.map((section) => (
          <li
            key={section.id}
            className={open === section.id ? "section-row open" : "section-row"}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => drop(e, section.id)}
            draggable={dragged === section.id}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", section.id)}
            onDragEnd={() => setDragged(null)}
          >
            <div className="section-head">
              <button
                type="button"
                className="grip secondary"
                aria-label={t("admin.move")}
                title={t("admin.move")}
                onPointerDown={() => setDragged(section.id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                    e.preventDefault();
                    nudge(section.id, e.key === "ArrowUp" ? -1 : 1);
                  }
                }}
              >
                ⠿
              </button>
              <span className="pill">{t(`admin.kind.${section.kind}`)}</span>
              <span className="section-title">{rowTitle(section) || t("admin.untitled")}</span>
              {hasEnglish(section.content) ? (
                <span className="pill" title={t("admin.en.on")}>EN</span>
              ) : (
                <span className="pill grey" title={t("admin.en.off")}>EN</span>
              )}
              <button
                type="button"
                className="icon-button secondary"
                aria-label={t("admin.row.edit")}
                aria-expanded={open === section.id}
                onClick={() => setOpen(open === section.id ? null : section.id)}
              >
                ✎
              </button>
            </div>
            {open === section.id && <SectionForm section={section} adding={false} onClose={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
