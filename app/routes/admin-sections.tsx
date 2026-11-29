import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import { ICONS, imagesOf, isKind, isPage, itemRows, KINDS, parseContent, type Page, type Section } from "../sections";
import {
  addSection,
  checkImage,
  getSection,
  listSections,
  moveSection,
  removeSection,
  saveSection,
  storeImage,
} from "../sections.server";
import { currentView } from "../session.server";
import type { Route } from "./+types/admin-sections";

async function admin(request: Request, page: unknown): Promise<Page> {
  if (!isPage(page)) throw new Response("Not found", { status: 404 });
  if ((await currentView(request)) !== "admin") throw new Response("Forbidden", { status: 403 });
  return page;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await admin(request, params.page);
  return { page, sections: await listSections(env.DB, page) };
}

export async function action({ request, params }: Route.ActionArgs) {
  const page = await admin(request, params.page);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  switch (form.get("intent")) {
    case "add": {
      const kind = form.get("kind");
      if (isKind(kind)) await addSection(env.DB, page, kind);
      break;
    }
    case "move":
      await moveSection(env.DB, id, form.get("direction") === "up" ? "up" : "down");
      break;
    case "remove": {
      const section = await getSection(env.DB, id);
      await removeSection(env.DB, id);
      if (section) await Promise.all(imagesOf(section.content).map((key) => env.FILES.delete(key)));
      break;
    }
    case "save": {
      const section = await getSection(env.DB, id);
      if (!section) break;
      const parsed = parseContent(section.kind, form, section.content);
      if ("error" in parsed) return { id, error: parsed.error };
      const upload = form.get("image");
      if (upload instanceof File && upload.size > 0 && (section.kind === "hero" || section.kind === "text_image")) {
        const error = checkImage(upload);
        if (error) return { id, error };
        parsed.content.image = await storeImage(env.FILES, upload);
      }
      // The k-th kept form row became the k-th item.
      const uploads = new Map<number, File>();
      if (section.kind === "blocks" || section.kind === "press") {
        for (const [k, row] of itemRows(form).entries()) {
          const file = form.get(`itemImage${row}`);
          if (file instanceof File && file.size > 0) uploads.set(k, file);
        }
        for (const file of uploads.values()) {
          const error = checkImage(file);
          if (error) return { id, error };
        }
        for (const [k, file] of uploads) parsed.content.items![k].image = await storeImage(env.FILES, file);
      }
      await saveSection(env.DB, id, parsed.content);
      const stillUsed = new Set(imagesOf(parsed.content));
      await Promise.all(imagesOf(section.content).filter((key) => !stillUsed.has(key)).map((key) => env.FILES.delete(key)));
      break;
    }
  }
  return { id, error: null };
}

function SectionForm({ section, first, last, error }: { section: Section; first: boolean; last: boolean; error: string | null }) {
  const t = useT();
  const { content, kind } = section;
  const hidden = (intent: string) => (
    <>
      <input type="hidden" name="id" value={section.id} />
      <input type="hidden" name="intent" value={intent} />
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
  const items = [...(content.items ?? []), { title: { fr: "", en: "" }, text: { fr: "", en: "" }, url: "", image: null }];
  const buttons = [...content.buttons, { label: { fr: "", en: "" }, url: "" }];
  return (
    <section>
      <h2>{t(`admin.kind.${kind}`)}</h2>
      <Form method="post" encType="multipart/form-data">
        {hidden("save")}
        {error && <p role="alert">{t(`admin.error.${error}` as MessageKey)}</p>}
        {kind !== "buttons" && (
          <>
            {field("admin.title.fr", "titleFr", content.title.fr)}
            {field("admin.title.en", "titleEn", content.title.en)}
          </>
        )}
        {(kind === "hero" || kind === "text" || kind === "text_image" || kind === "contact_form") && (
          <>
            {field("admin.text.fr", "textFr", content.text.fr, true)}
            {field("admin.text.en", "textEn", content.text.en, true)}
          </>
        )}
        {kind === "contact_form" && field("admin.recipient", "recipient", content.recipient ?? "")}
        {kind === "video" && field("admin.video", "video", content.video ?? "")}
        {(kind === "blocks" || kind === "press" || kind === "faq") &&
          items.map((item, i) => (
            <fieldset key={i}>
              <legend>{t(`admin.item.${kind}` as MessageKey).replace("{n}", String(i + 1))}</legend>
              {field("admin.item.titleFr", `itemTitleFr${i}`, item.title.fr)}
              {field("admin.item.titleEn", `itemTitleEn${i}`, item.title.en)}
              {field("admin.item.textFr", `itemTextFr${i}`, item.text.fr, true)}
              {field("admin.item.textEn", `itemTextEn${i}`, item.text.en, true)}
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
        {kind === "buttons" &&
          buttons.map((button, i) => (
            <fieldset key={i}>
              <legend>{t("admin.button").replace("{n}", String(i + 1))}</legend>
              {field("admin.button.labelFr", `buttonLabelFr${i}`, button.label.fr)}
              {field("admin.button.labelEn", `buttonLabelEn${i}`, button.label.en)}
              <p>
                <label>
                  <input type="checkbox" name={`buttonJoin${i}`} defaultChecked={button.join} /> {t("admin.button.join")}
                </label>
              </p>
              {field("admin.button.url", `buttonUrl${i}`, button.url)}
            </fieldset>
          ))}
        <button type="submit">{t("admin.save")}</button>
      </Form>
      <Form method="post">
        {hidden("move")}
        <button type="submit" name="direction" value="up" disabled={first}>
          {t("admin.up")}
        </button>
        <button type="submit" name="direction" value="down" disabled={last}>
          {t("admin.down")}
        </button>
      </Form>
      <Form method="post">
        {hidden("remove")}
        <button type="submit">{t("admin.remove")}</button>
      </Form>
    </section>
  );
}

export default function AdminSections() {
  const t = useT();
  const { page, sections } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("admin.title")}</Heading>
      <p>
        <Link to="/">{t("admin.page.public")}</Link> | <Link to="/adherent">{t("admin.page.adherent")}</Link> |{" "}
        <Link to="/admin/sections/header">{t("admin.page.header")}</Link>
      </p>
      <h2>{t(`admin.page.${page}`)}</h2>
      {sections.map((section, i) => (
        <SectionForm
          key={section.id}
          section={section}
          first={i === 0}
          last={i === sections.length - 1}
          error={result?.id === section.id ? result.error : null}
        />
      ))}
      <Form method="post">
        <input type="hidden" name="intent" value="add" />
        <select name="kind" aria-label={t("admin.add")}>
          {KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`admin.kind.${kind}`)}
            </option>
          ))}
        </select>
        <button type="submit">{t("admin.add")}</button>
      </Form>
    </Layout>
  );
}
