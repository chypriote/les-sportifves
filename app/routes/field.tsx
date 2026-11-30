import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { getField } from "../fields.server";
import { localized, prefixFor, useLang, useT } from "../i18n";
import { currentView, signInRedirect } from "../session.server";
import type { Route } from "./+types/field";

export async function loader({ request, params }: Route.LoaderArgs) {
  const view = await currentView(request);
  if (!view) throw signInRedirect(request);
  return { view, ...(await getField(env.DB, view, params.id)) };
}

export default function Field() {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const { view, field, shoeAdvice, guide, photos } = useLoaderData<typeof loader>();
  const accordion = (title: string, list: typeof guide) =>
    list.length > 0 && (
      <details className="accordion">
        <summary>
          <span>{title}</span>
          <span className="accordion-state">{`${list.length} ${t("fields.photoCount")}`}</span>
        </summary>
        <ol className="field-photos">
          {list.map((p) => (
            <li key={p.id}>
              <figure>
                <img src={`/files/${p.id}`} alt="" loading="lazy" width={480} />
                <figcaption>{localized(lang, p.captionFr ?? "", p.captionEn)}</figcaption>
              </figure>
            </li>
          ))}
        </ol>
      </details>
    );
  return (
    <Layout>
      <p className="back-link">
        <Link to={`${prefix}/fields`}>{t("fields.backLink")}</Link>
      </p>
      <PitchBanner
        title={field.name}
        actions={
          view === "admin" && (
            <Link className="button" to={`${prefix}/fields/${field.id}/edit`}>
              <span className="label">{t("fields.edit")}</span>
            </Link>
          )
        }
      />
      <div className="card field-info">
        <h2>{t("fields.info")}</h2>
        <div className="field-info-address">
          <p>{field.address}</p>
          {field.mapsUrl && (
            <a className="secondary icon-button" href={field.mapsUrl} rel="noopener noreferrer" aria-label={t("fields.maps")} title={t("fields.maps")}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
            </a>
          )}
        </div>
        <p>
          {field.fiveASide && <span className="pill neutral">{t("fields.pill5")}</span>}{" "}
          {field.sevenASide && <span className="pill neutral">{t("fields.pill7")}</span>}
        </p>
        <p>{localized(lang, field.descriptionFr ?? "", field.descriptionEn)}</p>
        {shoeAdvice && (
          <div className="shoe-advice">
            {shoeAdvice.hasPicture && <img src={`/shoe-advice/${shoeAdvice.id}/picture`} alt="" loading="lazy" width={96} />}
            <div>
              <h3>{localized(lang, shoeAdvice.nameFr, shoeAdvice.nameEn)}</h3>
              <p>{localized(lang, shoeAdvice.textFr, shoeAdvice.textEn)}</p>
            </div>
          </div>
        )}
      </div>
      {accordion(t("fields.guide"), guide)}
      {accordion(t("fields.photos"), photos)}
    </Layout>
  );
}
