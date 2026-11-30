import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { SectionView } from "../components/SectionView";
import { prefixFor, useLang, useT } from "../i18n";
import { canSee, pick, publicSection } from "../sections";
import { listLinkedSections } from "../sections.server";
import { currentView, signInRedirect } from "../session.server";
import type { Route } from "./+types/adherent";

export async function loader({ request }: Route.LoaderArgs) {
  const view = await currentView(request);
  if (!canSee("adherent", view)) {
    return signInRedirect(request);
  }
  return { sections: (await listLinkedSections(env.DB, "adherent", env.HELLOASSO_ORGANIZATION)).map(publicSection), turnstileSiteKey: env.TURNSTILE_SITE_KEY, admin: view === "admin" };
}

export default function Adherent() {
  const t = useT();
  const lang = useLang();
  const { sections, admin, turnstileSiteKey } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner
        title={t("adherent.title")}
        actions={
          admin && (
            <Link className="button secondary" to="/admin/sections/adherent" title={t("admin.edit")}>
              <span aria-hidden="true">✎</span> <span className="label">{t("admin.edit")}</span>
            </Link>
          )
        }
      />
      <div className="reading">
        <p>{t("adherent.intro")}</p>
        {sections.map((section) => {
          const title = pick(lang, section.content.title);
          if (!title) return <SectionView key={section.id} section={section} lang={lang} turnstileSiteKey={turnstileSiteKey} />;
          return (
            <details key={section.id} className="accordion">
              <summary>{title}</summary>
              <SectionView section={section} lang={lang} turnstileSiteKey={turnstileSiteKey} hideTitle />
            </details>
          );
        })}
        <p>
          <Link to={`${prefixFor(lang)}/reglement`}>{t("adherent.reglement")}</Link>
        </p>
      </div>
    </Layout>
  );
}
