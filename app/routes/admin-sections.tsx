import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import { isKind, isPage, KINDS, parseContent, type Page, type Section } from "../sections";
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
      if (section?.content.image) await env.FILES.delete(section.content.image);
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
      await saveSection(env.DB, id, parsed.content);
      if (section.content.image && section.content.image !== parsed.content.image) {
        await env.FILES.delete(section.content.image);
      }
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
            {field("admin.text.fr", "textFr", content.text.fr, true)}
            {field("admin.text.en", "textEn", content.text.en, true)}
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
        <Link to="/">{t("admin.page.public")}</Link> | <Link to="/adherent">{t("admin.page.adherent")}</Link>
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
