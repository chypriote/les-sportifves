import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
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
import { requireRight } from "../session.server";
import type { Route } from "./+types/field-edit";
import { dispatch } from "../action";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view } = await requireRight(request, "admin");
  const advice = await listShoeAdvice(env.DB, view);
  const options = advice.map((a) => ({
    id: a.id,
    nameFr: a.nameFr,
    nameEn: a.nameEn,
    textFr: a.textFr,
    textEn: a.textEn,
    hasPicture: a.r2Key !== null,
  }));
  if (!params.id) return { field: null, guide: [], photos: [], options };
  return { ...(await getField(env.DB, view, params.id)), options };
}

export async function action({ request, params }: Route.ActionArgs) {
  const { view } = await requireRight(request, "admin");
  const prefix = prefixFor(langFromPath(new URL(request.url).pathname));
  const form = await request.formData();
  const photoId = formText(form, "photoId");
  // Every intent but "save" is about a photo of a Field that exists.
  const fieldId = () => {
    if (!params.id) throw new Response(null, { status: 400 });
    return params.id;
  };
  const move = (direction: "up" | "down") => async () => {
    fieldId();
    await movePhoto(env.DB, view, photoId, direction);
    return { ok: true };
  };
  return dispatch(form, {
    save: async () => {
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
    },
    addPhoto: async () => {
      const file = form.get("file");
      const kind: PhotoKind = formText(form, "kind") === "field" ? "field" : "guide";
      const result = await addPhoto(env.DB, env.FILES, view, fieldId(), {
        kind,
        file: file instanceof File ? file : new File([], ""),
        captionFr: formText(form, "captionFr"),
        captionEn: formText(form, "captionEn"),
      });
      return "error" in result ? { photoError: result.error } : { ok: true };
    },
    caption: async () => {
      fieldId();
      const result = await updateCaption(env.DB, view, photoId, formText(form, "captionFr"), formText(form, "captionEn"));
      return "error" in result ? { photoError: result.error } : { ok: true };
    },
    up: move("up"),
    down: move("down"),
    delete: async () => {
      fieldId();
      await deletePhoto(env.DB, env.FILES, view, photoId);
      return { ok: true };
    },
  });
}

export default function FieldEdit() {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const { field, guide, photos, options } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const errors: FieldErrors = (result && "errors" in result && result.errors) || {};
  const photoError = result && "photoError" in result ? result.photoError : null;
  const bad = (key: keyof typeof errors) => (errors[key] ? { "aria-invalid": true as const } : {});

  const [isUsed, setIsUsed] = useState(field?.isUsed ?? true);
  const [descLang, setDescLang] = useState<"fr" | "en">("fr");
  const [adviceId, setAdviceId] = useState(field?.shoeAdviceId ?? "");
  const advice = options.find((o) => o.id === adviceId);
  const adviceName = advice ? localized(lang, advice.nameFr, advice.nameEn) : t("fields.shoeNone");
  const count = (n: number) => `${n} ${t("fields.photoCount")}`;

  const photoLines = (list: typeof guide) =>
    list.map((p) => (
      <Form method="post" key={p.id} className="photo-line">
        <input type="hidden" name="photoId" value={p.id} />
        <img src={`/files/${p.id}`} alt="" loading="lazy" />
        <label>
          {t("photo.captionFr")} <input name="captionFr" defaultValue={p.captionFr ?? ""} required />
        </label>
        <label>
          {t("photo.captionEn")} <input name="captionEn" defaultValue={p.captionEn ?? ""} />
        </label>
        <button name="intent" value="caption">{t("photo.save")}</button>
        <button name="intent" value="up" className="secondary">{t("photo.up")}</button>
        <button name="intent" value="down" className="secondary">{t("photo.down")}</button>
        <button name="intent" value="delete" className="danger">{t("photo.delete")}</button>
      </Form>
    ));

  const addPhoto = (kind: PhotoKind, label: string) => (
    <Form method="post" encType="multipart/form-data" className="add-photo">
      <input type="hidden" name="intent" value="addPhoto" />
      <input type="hidden" name="kind" value={kind} />
      <label>
        {t("photo.file")} <input type="file" name="file" accept="image/*" required />
      </label>
      <label>
        {t("photo.captionFr")} <input name="captionFr" required />
      </label>
      <label>
        {t("photo.captionEn")} <input name="captionEn" />
      </label>
      <button type="submit" className="secondary">{label}</button>
    </Form>
  );

  return (
    <Layout>
      <Link className="back-link" to={field ? `${prefix}/fields/${field.id}` : `${prefix}/fields`}>
        ‹ {field ? field.name : t("fields.title")}
      </Link>
      <PitchBanner title={field ? t("fields.editTitle") : t("fields.newTitle")} />
      {Object.keys(errors).length > 0 && (
        <p className="banner" role="alert">
          {t("fields.error")}
        </p>
      )}
      <Form method="post" id="field-form">
        <input type="hidden" name="intent" value="save" />
        <div className="form-card">
          <h2>{t("fields.info")}</h2>
          <fieldset className="chips">
            <legend>{t("fields.type")}</legend>
            <label className="chip">
              <input type="radio" name="isUsed" value="on" checked={isUsed} onChange={() => setIsUsed(true)} />
              {t("fields.typeClub")}
            </label>
            <label className="chip">
              <input type="radio" name="away" checked={!isUsed} onChange={() => setIsUsed(false)} />
              {t("fields.away")}
            </label>
          </fieldset>
          <p>
            <label>
              {t("fields.name")} <input name="name" defaultValue={field?.name} required {...bad("name")} />
            </label>
            {errors.name && <span className="field-error">{t("fields.nameRequired")}</span>}
          </p>
          <p>
            <label>
              {t("fields.address")} <input name="address" defaultValue={field?.address} required {...bad("address")} />
            </label>
          </p>
          <div hidden={!isUsed}>
            <p>
              <label>
                {t("fields.mapsUrl")}{" "}
                <input type="url" name="mapsUrl" defaultValue={field?.mapsUrl ?? ""} {...bad("mapsUrl")} />
              </label>
            </p>
            <fieldset className="chips" {...bad("format")}>
              <legend>{t("fields.formats")}</legend>
              <label className="chip">
                <input type="checkbox" name="fiveASide" defaultChecked={field?.fiveASide} /> {t("fields.format5")}
              </label>
              <label className="chip">
                <input type="checkbox" name="sevenASide" defaultChecked={field?.sevenASide} /> {t("fields.format7")}
              </label>
            </fieldset>
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={descLang === "fr"} onClick={() => setDescLang("fr")}>
                {t("fields.tabFr")}
              </button>
              <button type="button" role="tab" aria-selected={descLang === "en"} onClick={() => setDescLang("en")}>
                {t("fields.tabEn")}
              </button>
            </div>
            <p hidden={descLang !== "fr"}>
              <label>
                {t("fields.descriptionFr")}
                <textarea name="descriptionFr" defaultValue={field?.descriptionFr ?? ""} {...bad("descriptionFr")} />
              </label>
            </p>
            <p hidden={descLang !== "en"}>
              <label>
                {t("fields.descriptionEn")}
                <textarea name="descriptionEn" defaultValue={field?.descriptionEn ?? ""} />
              </label>
            </p>
          </div>
        </div>
        <details className="accordion" name="field-sections">
          <summary>
            {t("fields.shoeAdvice")} <span className="state">{adviceName}</span>
          </summary>
          <label>
            {t("fields.shoeAdvice")}
            <select name="shoeAdviceId" value={adviceId} onChange={(e) => setAdviceId(e.target.value)} {...bad("shoeAdvice")}>
              <option value="">{t("fields.shoeNone")}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {localized(lang, o.nameFr, o.nameEn)}
                </option>
              ))}
            </select>
          </label>
          {advice && (
            <div className="shoe-preview">
              {advice.hasPicture && <img src={`/shoe-advice/${advice.id}/picture`} alt="" />}
              <div>
                <strong>{adviceName}</strong>
                <p>{localized(lang, advice.textFr, advice.textEn)}</p>
              </div>
            </div>
          )}
          <p>{t("fields.shoeNote")}</p>
          <Link to={`${prefix}/admin/shoe-advice`}>{t("shoeAdvice.manage")}</Link>
        </details>
      </Form>
      {field?.isUsed && isUsed && (
        <>
          {photoError === "file" && <p className="banner" role="alert">{t("photo.errorFile")}</p>}
          {photoError === "caption" && <p className="banner" role="alert">{t("photo.errorCaption")}</p>}
          <details className="accordion" name="field-sections">
            <summary>
              {t("fields.guide")} <span className="state">{count(guide.length)}</span>
            </summary>
            {photoLines(guide)}
            {addPhoto("guide", t("fields.addGuide"))}
          </details>
          <details className="accordion" name="field-sections">
            <summary>
              {t("fields.photos")} <span className="state">{count(photos.length)}</span>
            </summary>
            {photoLines(photos)}
            {addPhoto("field", t("fields.addPhoto"))}
          </details>
        </>
      )}
      <div className="form-actions">
        <button type="submit" form="field-form">{t("fields.save")}</button>
        <Link className="button secondary" to={field ? `${prefix}/fields/${field.id}` : `${prefix}/fields`}>
          {t("fields.cancel")}
        </Link>
      </div>
    </Layout>
  );
}
