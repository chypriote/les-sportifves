import { useState } from "react";
import { Form, Link, useActionData } from "react-router";
import { localized, prefixFor, useLang, useT } from "../i18n";
import type { ShoeAdviceErrors } from "../shoe-advice.server";
import { Layout } from "./Layout";
import { PitchBanner } from "./PitchBanner";

export type AdviceRow = {
  id: string;
  nameFr: string;
  nameEn: string | null;
  textFr: string;
  textEn: string | null;
  r2Key: string | null;
  fieldNames: string[];
};

const PlusIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const TrashIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

const FieldIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M12 5v14" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// Desktop: list on the left, form on the right. Phone: the list, or the form on its own page.
// `selected` is the record in the form; `creating` is the empty form; both absent = the list alone.
export function ShoeAdviceAdmin({ advice, selected, creating = false }: { advice: AdviceRow[]; selected?: AdviceRow; creating?: boolean }) {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const formOpen = creating || !!selected;
  return (
    <Layout>
      <PitchBanner
        title={t("shoeAdvice.title")}
        actions={
          <Link className="button" to={`${prefix}/admin/shoe-advice/new`} aria-label={t("shoeAdvice.new")}>
            <PlusIcon /> <span className="label">{t("shoeAdvice.new")}</span>
          </Link>
        }
      />
      <div className="shoe-split" data-form={formOpen ? "" : undefined}>
        <div className="shoe-list">
          {advice.length === 0 ? (
            <p>{t("shoeAdvice.empty")}</p>
          ) : (
            <ul>
              {advice.map((a) => (
                <li key={a.id} aria-selected={selected?.id === a.id ? "true" : undefined}>
                  <Link to={`${prefix}/admin/shoe-advice/${a.id}`}>
                    {a.r2Key ? <img src={`/shoe-advice/${a.id}/picture`} alt="" width={40} height={40} loading="lazy" /> : <span className="thumb" />}
                    <span>{localized(lang, a.nameFr, a.nameEn)}</span>
                  </Link>
                  {a.fieldNames.length === 0 ? (
                    <span className="field-count">–</span>
                  ) : (
                    <span className="field-count" title={a.fieldNames.join(", ")}>
                      <FieldIcon /> {a.fieldNames.length}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        {formOpen && <AdviceForm key={selected?.id ?? "new"} advice={selected} />}
      </div>
    </Layout>
  );
}

function AdviceForm({ advice }: { advice?: AdviceRow }) {
  const t = useT();
  const prefix = prefixFor(useLang());
  const result = useActionData<{ errors?: ShoeAdviceErrors }>();
  const errors: ShoeAdviceErrors = result?.errors ?? {};
  const bad = (key: keyof ShoeAdviceErrors) => (errors[key] ? { "aria-invalid": true as const } : {});
  // A French error opens the French tab. Both tabs stay in the page so nothing typed is lost.
  const [tab, setTab] = useState<"fr" | "en">("fr");
  const names = advice?.fieldNames ?? [];
  const confirmText = names.length
    ? t("shoeAdvice.confirmDelete").replace("{names}", names.join(", "))
    : t("shoeAdvice.confirmDeleteUnused");
  const list = `${prefix}/admin/shoe-advice`;
  return (
    <div className="shoe-form">
      <Link className="shoe-back" to={list}>
        {t("shoeAdvice.back")}
      </Link>
      {Object.keys(errors).length > 0 && <p role="alert">{t("shoeAdvice.error")}</p>}
      <div className="tabs" role="tablist">
        {(["fr", "en"] as const).map((code) => (
          <button key={code} type="button" role="tab" aria-selected={tab === code} aria-current={tab === code ? "page" : undefined} onClick={() => setTab(code)}>
            {t(code === "fr" ? "shoeAdvice.tabFr" : "shoeAdvice.tabEn")}
          </button>
        ))}
      </div>
      <Form method="post" encType="multipart/form-data" id="advice-form">
        <div hidden={tab !== "fr"}>
          <p>
            <label>
              {t("shoeAdvice.nameFr")} <input name="nameFr" defaultValue={advice?.nameFr} required {...bad("nameFr")} />
            </label>
          </p>
          <p>
            <label>
              {t("shoeAdvice.textFr")}
              <br />
              <textarea name="textFr" defaultValue={advice?.textFr} required {...bad("textFr")} />
            </label>
          </p>
        </div>
        <div hidden={tab !== "en"}>
          <p>
            <label>
              {t("shoeAdvice.nameEn")} <input name="nameEn" defaultValue={advice?.nameEn ?? ""} />
            </label>
          </p>
          <p>
            <label>
              {t("shoeAdvice.textEn")}
              <br />
              <textarea name="textEn" defaultValue={advice?.textEn ?? ""} />
            </label>
          </p>
        </div>
        <p>
          {advice?.r2Key && <img src={`/shoe-advice/${advice.id}/picture`} alt="" width={160} />}
          <label>
            {advice?.r2Key ? t("shoeAdvice.replace") : t("shoeAdvice.picture")}{" "}
            <input type="file" name="picture" accept="image/*" required={!advice?.r2Key} {...bad("picture")} />
          </label>
        </p>
        {names.length > 0 && <p className="mute">{t("shoeAdvice.usedBy").replace("{n}", String(names.length)).replace("{names}", names.join(", "))}</p>}
        <div className="form-actions">
          <button type="submit" name="intent" value="save">
            {t("shoeAdvice.save")}
          </button>
          <Link className="button secondary" to={list}>
            {t("shoeAdvice.cancel")}
          </Link>
          {advice && (
            <button
              type="submit"
              form="advice-delete"
              className="trash"
              aria-label={t("shoeAdvice.delete")}
              title={t("shoeAdvice.delete")}
              onClick={(e) => {
                if (!window.confirm(confirmText)) e.preventDefault();
              }}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      </Form>
      {advice && (
        <Form method="post" id="advice-delete">
          <input type="hidden" name="intent" value="delete" />
        </Form>
      )}
    </div>
  );
}
