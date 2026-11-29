import { env } from "cloudflare:workers";
import { Link, redirect, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { getField } from "../fields.server";
import { langFromPath, localized, prefixFor, useLang, useT } from "../i18n";
import { currentView } from "../session.server";
import type { Route } from "./+types/field";

export async function loader({ request, params }: Route.LoaderArgs) {
  const view = await currentView(request);
  const { pathname } = new URL(request.url);
  if (!view) throw redirect(`${prefixFor(langFromPath(pathname))}/sign-in`);
  return { view, ...(await getField(env.DB, view, params.id)) };
}

export default function Field() {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const { view, field, guide, photos } = useLoaderData<typeof loader>();
  const figures = (list: typeof guide) => (
    <ol>
      {list.map((p) => (
        <li key={p.id}>
          <figure>
            <img src={`/files/${p.id}`} alt="" loading="lazy" width={480} />
            <figcaption>{localized(lang, p.captionFr ?? "", p.captionEn)}</figcaption>
          </figure>
        </li>
      ))}
    </ol>
  );
  return (
    <Layout>
      <Heading>{field.name}</Heading>
      <p>{field.address}</p>
      <p>
        {[field.fiveASide && t("fields.format5"), field.sevenASide && t("fields.format7")].filter(Boolean).join(", ")}
      </p>
      {field.mapsUrl && (
        <p>
          <a href={field.mapsUrl} rel="noopener noreferrer">
            {t("fields.maps")}
          </a>
        </p>
      )}
      <h2>{t("fields.description")}</h2>
      <p>{localized(lang, field.descriptionFr ?? "", field.descriptionEn)}</p>
      <h2>{t("fields.shoeAdvice")}</h2>
      <p>{localized(lang, field.shoeAdviceFr ?? "", field.shoeAdviceEn)}</p>
      {guide.length > 0 && (
        <>
          <h2>{t("fields.guide")}</h2>
          {figures(guide)}
        </>
      )}
      {photos.length > 0 && (
        <>
          <h2>{t("fields.photos")}</h2>
          {figures(photos)}
        </>
      )}
      <p>
        {view === "admin" && <Link to={`${prefix}/fields/${field.id}/edit`}>{t("fields.edit")}</Link>}{" "}
        <Link to={`${prefix}/fields`}>{t("fields.back")}</Link>
      </p>
    </Layout>
  );
}
