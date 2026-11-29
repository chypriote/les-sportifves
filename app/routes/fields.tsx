import { env } from "cloudflare:workers";
import { Link, redirect, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { listFields } from "../fields.server";
import { langFromPath, prefixFor, useLang, useT } from "../i18n";
import { currentView } from "../session.server";
import type { Route } from "./+types/fields";

export async function loader({ request }: Route.LoaderArgs) {
  const view = await currentView(request);
  const { pathname } = new URL(request.url);
  if (!view) throw redirect(`${prefixFor(langFromPath(pathname))}/sign-in`);
  return { view, fields: await listFields(env.DB, view) };
}

export default function Fields() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { view, fields } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("fields.title")}</Heading>
      {view === "admin" && <Link to={`${prefix}/fields/new`}>{t("fields.new")}</Link>}
      {fields.length === 0 ? (
        <p>{t("fields.empty")}</p>
      ) : (
        <ul>
          {fields.map((f) => (
            <li key={f.id}>
              <Link to={`${prefix}/fields/${f.id}${f.isUsed ? "" : "/edit"}`}>{f.name}</Link>
              {!f.isUsed && ` (${t("fields.away")})`}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
