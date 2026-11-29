import { Form, Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { prefixFor, useLang, useT } from "../i18n";
import { currentView } from "../session.server";
import type { Route } from "./+types/home";

export async function loader({ request }: Route.LoaderArgs) {
  return { view: await currentView(request) };
}

export default function Home() {
  const t = useT();
  const lang = useLang();
  const { view } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("home.title")}</Heading>
      <p>{t("home.intro")}</p>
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
              <Link to={lang === "en" ? "/en/admin/people" : "/admin/people"}>{t("admin.people.title")}</Link>
            </p>
          )}
          {view !== "visitor" && <Link to={`${prefixFor(lang)}/fields`}>{t("fields.link")}</Link>}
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
