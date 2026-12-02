import { Form, Link, useLoaderData } from "react-router";
import { env } from "cloudflare:workers";
import { Layout } from "../components/Layout";
import { SectionView } from "../components/SectionView";
import { prefixFor, useLang, useT } from "../i18n";
import { homeVariants, publicSection } from "../sections";
import { listLinkedSections } from "../sections.server";
import { currentView } from "../session.server";
import type { Route } from "./+types/home";

export async function loader({ request }: Route.LoaderArgs) {
  return { view: await currentView(request), sections: (await listLinkedSections(env.DB, "public", env.HELLOASSO_ORGANIZATION)).map(publicSection), turnstileSiteKey: env.TURNSTILE_SITE_KEY };
}

export default function Home() {
  const t = useT();
  const lang = useLang();
  const { view, sections, turnstileSiteKey } = useLoaderData<typeof loader>();
  const variants = homeVariants(sections);
  return (
    <Layout public>
      <title>Les Sportif.ve.s</title>
      <h1 className="sr-only">{t("home.title")}</h1>
      {sections.map((section, i) => (
        <SectionView key={section.id} section={section} lang={lang} turnstileSiteKey={turnstileSiteKey} variant={variants[i]} />
      ))}
      <p className="calendar-link">
        <a href="/calendar.ics">{t("calendar.link")}</a>
      </p>
      {view ? (
        <>
          <p>{t(`view.${view}`)}</p>
          {view !== "visitor" && (
            <p>
              <Link to={lang === "en" ? "/en/adherents" : "/adherents"}>{t("adherents.title")}</Link>{" "}
              <Link to={lang === "en" ? "/en/me" : "/me"}>{t("record.title")}</Link>
            </p>
          )}
          {view === "admin" && (
            <p>
              <Link to={lang === "en" ? "/en/admin/people" : "/admin/people"}>{t("admin.people.title")}</Link>{" "}
              <Link to={lang === "en" ? "/en/admin/payments" : "/admin/payments"}>{t("admin.payments.title")}</Link>{" "}
              <Link to={lang === "en" ? "/en/admin/seasons" : "/admin/seasons"}>{t("admin.seasons.title")}</Link>{" "}
              <Link to={`${prefixFor(lang)}/admin/certificates`}>{t("docs.missing.link")}</Link>{" "}
              <Link to={`${prefixFor(lang)}/admin/tournaments`}>{t("admin.tournaments.title")}</Link>{" "}
              <Link to={`${prefixFor(lang)}/admin/open-events`}>{t("admin.openEvents.title")}</Link>
            </p>
          )}
          {view !== "visitor" && (
            <p>
              <Link to={lang === "en" ? "/en/payments" : "/payments"}>{t("payments.title")}</Link>{" "}
              <Link to={`${prefixFor(lang)}/tournaments`}>{t("tournaments.title")}</Link>{" "}
              <Link to={`${prefixFor(lang)}/open-events`}>{t("openEvents.title")}</Link>
            </p>
          )}
          {view !== "visitor" && <Link to={`${prefixFor(lang)}/admin/lundi`}>{t("sessions.link")}</Link>}
          {view !== "visitor" && <Link to={`${prefixFor(lang)}/fields`}>{t("fields.link")}</Link>}
          <Link to={`${prefixFor(lang)}/adherent`}>{t("adherent.link")}</Link>
          {view === "admin" && <Link to="/admin/sections/public">{t("admin.edit")}</Link>}
          <Form method="post" action="/sign-out">
            <button type="submit">{t("signOut")}</button>
          </Form>
        </>
      ) : (
        <Link to={lang === "en" ? "/en/sign-in" : "/sign-in"}>{t("signIn.link")}</Link>
      )}
    </Layout>
  );
}
