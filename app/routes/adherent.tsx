import { env } from "cloudflare:workers";
import { Link, redirect, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { SectionView } from "../components/SectionView";
import { langFromPath, useLang, useT } from "../i18n";
import { canSee } from "../sections";
import { listSections } from "../sections.server";
import { currentView } from "../session.server";
import type { Route } from "./+types/adherent";

export async function loader({ request }: Route.LoaderArgs) {
  const view = await currentView(request);
  if (!canSee("adherent", view)) {
    return redirect(langFromPath(new URL(request.url).pathname) === "en" ? "/en/sign-in" : "/sign-in");
  }
  return { sections: await listSections(env.DB, "adherent"), admin: view === "admin" };
}

export default function Adherent() {
  const t = useT();
  const lang = useLang();
  const { sections, admin } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("adherent.title")}</Heading>
      {sections.map((section) => (
        <SectionView key={section.id} section={section} lang={lang} />
      ))}
      {admin && <Link to="/admin/sections/adherent">{t("admin.edit")}</Link>}
    </Layout>
  );
}
