import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import {
  addPhoto,
  deletePhoto,
  getField,
  movePhoto,
  saveField,
  updateCaption,
  type FieldErrors,
  type FieldInput,
  type PhotoKind,
} from "../fields.server";
import { formText } from "../form";
import { listShoeAdvice } from "../shoe-advice.server";
import { langFromPath, localized, prefixFor, useLang, useT } from "../i18n";
import { currentView, signInRedirect } from "../session.server";
import type { Route } from "./+types/field-edit";

async function signedInView(request: Request) {
  const view = await currentView(request);
  if (!view) throw signInRedirect(request);
  return { view, prefix: prefixFor(langFromPath(new URL(request.url).pathname)) };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view } = await signedInView(request);
  if (view !== "admin") throw new Response(null, { status: 403 });
  const advice = await listShoeAdvice(env.DB, view);
  const options = advice.map((a) => ({ id: a.id, nameFr: a.nameFr, nameEn: a.nameEn }));
  if (!params.id) return { field: null, guide: [], photos: [], options };
  return { ...(await getField(env.DB, view, params.id)), options };
}

export async function action({ request, params }: Route.ActionArgs) {
  const { view, prefix } = await signedInView(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const photoId = formText(form, "photoId");
  if (intent === "save") {
    const input: FieldInput = {
      name: formText(form, "name"),
      address: formText(form, "address"),
      isUsed: form.has("isUsed"),
      fiveASide: form.has("fiveASide"),
      sevenASide: form.has("sevenASide"),
      descriptionFr: formText(form, "descriptionFr"),
      descriptionEn: formText(form, "descriptionEn"),
      shoeAdviceId: formText(form, "shoeAdviceId"),
      mapsUrl: formText(form, "mapsUrl"),
    };
    const result = await saveField(env.DB, view, params.id ?? null, input);
    if ("errors" in result) return { errors: result.errors };
    return redirect(`${prefix}/fields/${result.id}/edit`);
  }
  if (!params.id) throw new Response(null, { status: 400 });
  if (intent === "addPhoto") {
    const file = form.get("file");
    const kind: PhotoKind = formText(form, "kind") === "field" ? "field" : "guide";
    const result = await addPhoto(env.DB, env.FILES, view, params.id, {
      kind,
      file: file instanceof File ? file : new File([], ""),
      captionFr: formText(form, "captionFr"),
      captionEn: formText(form, "captionEn"),
    });
    return "error" in result ? { photoError: result.error } : { ok: true };
  }
  if (intent === "caption") {
    const result = await updateCaption(env.DB, view, photoId, formText(form, "captionFr"), formText(form, "captionEn"));
    return "error" in result ? { photoError: result.error } : { ok: true };
  }
  if (intent === "up" || intent === "down") await movePhoto(env.DB, view, photoId, intent);
  else if (intent === "delete") await deletePhoto(env.DB, env.FILES, view, photoId);
  return { ok: true };
}

export default function FieldEdit() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { field, guide, photos, options } = useLoaderData<typeof loader>();
  const lang = useLang();
  const result = useActionData<typeof action>();
  const errors: FieldErrors = (result && "errors" in result && result.errors) || {};
  const photoError = result && "photoError" in result ? result.photoError : null;
  const bad = (key: keyof typeof errors) => (errors[key] ? { "aria-invalid": true as const } : {});

  const photoSection = (kind: PhotoKind, list: typeof guide, title: string) => (
    <section>
      <h2>{title}</h2>
      <ol>
        {list.map((p) => (
          <li key={p.id}>
            <img src={`/files/${p.id}`} alt="" loading="lazy" width={160} />
            <Form method="post">
              <input type="hidden" name="photoId" value={p.id} />
              <label>
                {t("photo.captionFr")} <input name="captionFr" defaultValue={p.captionFr ?? ""} required />
              </label>{" "}
              <label>
                {t("photo.captionEn")} <input name="captionEn" defaultValue={p.captionEn ?? ""} />
              </label>{" "}
              <button name="intent" value="caption">{t("photo.save")}</button>{" "}
              <button name="intent" value="up">{t("photo.up")}</button>{" "}
              <button name="intent" value="down">{t("photo.down")}</button>{" "}
              <button name="intent" value="delete">{t("photo.delete")}</button>
            </Form>
          </li>
        ))}
      </ol>
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="addPhoto" />
        <input type="hidden" name="kind" value={kind} />
        <label>
          {t("photo.file")} <input type="file" name="file" accept="image/*" required />
        </label>{" "}
        <label>
          {t("photo.captionFr")} <input name="captionFr" required />
        </label>{" "}
        <label>
          {t("photo.captionEn")} <input name="captionEn" />
        </label>{" "}
        <button type="submit">{t("photo.add")}</button>
      </Form>
    </section>
  );

  return (
    <Layout>
      <Heading>{field ? field.name : t("fields.new")}</Heading>
      {Object.keys(errors).length > 0 && <p role="alert">{t("fields.error")}</p>}
      <Form method="post">
        <input type="hidden" name="intent" value="save" />
        <p>
          <label>
            {t("fields.name")} <input name="name" defaultValue={field?.name} required {...bad("name")} />
          </label>
        </p>
        <p>
          <label>
            {t("fields.address")} <input name="address" defaultValue={field?.address} required {...bad("address")} />
          </label>
        </p>
        <p>
          <label>
            <input type="checkbox" name="isUsed" defaultChecked={field?.isUsed ?? true} /> {t("fields.isUsed")}
          </label>
        </p>
        <fieldset {...bad("format")}>
          <legend>{t("fields.formats")}</legend>
          <label>
            <input type="checkbox" name="fiveASide" defaultChecked={field?.fiveASide} /> {t("fields.format5")}
          </label>{" "}
          <label>
            <input type="checkbox" name="sevenASide" defaultChecked={field?.sevenASide} /> {t("fields.format7")}
          </label>
        </fieldset>
        <p>
          <label>
            {t("fields.descriptionFr")}
            <br />
            <textarea name="descriptionFr" defaultValue={field?.descriptionFr ?? ""} {...bad("descriptionFr")} />
          </label>
        </p>
        <p>
          <label>
            {t("fields.descriptionEn")}
            <br />
            <textarea name="descriptionEn" defaultValue={field?.descriptionEn ?? ""} />
          </label>
        </p>
        <p>
          <label>
            {t("fields.shoeAdvice")}{" "}
            <select name="shoeAdviceId" defaultValue={field?.shoeAdviceId ?? ""} {...bad("shoeAdvice")}>
              <option value="" />
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {localized(lang, o.nameFr, o.nameEn)}
                </option>
              ))}
            </select>
          </label>{" "}
          <Link to={`${prefix}/admin/shoe-advice`}>{t("shoeAdvice.manage")}</Link>
        </p>
        <p>
          <label>
            {t("fields.mapsUrl")}{" "}
            <input type="url" name="mapsUrl" defaultValue={field?.mapsUrl ?? ""} {...bad("mapsUrl")} />
          </label>
        </p>
        <button type="submit">{t("fields.save")}</button>
      </Form>
      {field?.isUsed && (
        <>
          {photoError === "file" && <p role="alert">{t("photo.errorFile")}</p>}
          {photoError === "caption" && <p role="alert">{t("photo.errorCaption")}</p>}
          {photoSection("guide", guide, t("fields.guide"))}
          {photoSection("field", photos, t("fields.photos"))}
        </>
      )}
      <p>
        {field?.isUsed && <Link to={`${prefix}/fields/${field.id}`}>{field.name}</Link>}{" "}
        <Link to={`${prefix}/fields`}>{t("fields.back")}</Link>
      </p>
    </Layout>
  );
}
