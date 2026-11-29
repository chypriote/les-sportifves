import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { localized, prefixFor, useLang, useT } from "../i18n";
import { requireAdmin } from "../session.server";
import { listShoeAdvice } from "../shoe-advice.server";
import type { Route } from "./+types/admin-shoe-advice";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { advice: await listShoeAdvice(env.DB, "admin") };
}

export default function AdminShoeAdvice() {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const { advice } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("shoeAdvice.title")}</Heading>
      <p>
        <Link to={`${prefix}/admin/shoe-advice/new`}>{t("shoeAdvice.new")}</Link>
      </p>
      {advice.length === 0 ? (
        <p>{t("shoeAdvice.empty")}</p>
      ) : (
        <ul>
          {advice.map((a) => (
            <li key={a.id}>
              <Link to={`${prefix}/admin/shoe-advice/${a.id}`}>{localized(lang, a.nameFr, a.nameEn)}</Link>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link to={`${prefix}/fields`}>{t("fields.back")}</Link>
      </p>
    </Layout>
  );
}
