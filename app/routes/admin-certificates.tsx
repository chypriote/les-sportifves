import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { listMissingCertificates } from "../documents.server";
import { useLang, useT } from "../i18n";
import { requireAdmin, today } from "../session.server";
import type { Route } from "./+types/admin-certificates";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { missing: await listMissingCertificates(env.DB, "admin", today()) };
}

export default function AdminCertificates() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { missing } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("docs.missing.title")}</Heading>
      {missing.length === 0 && <p>{t("docs.missing.empty")}</p>}
      <ul>
        {missing.map((p) => (
          <li key={p.id}>
            <Link to={`${prefix}/admin/people/${p.id}`}>
              {p.firstName} {p.surname}
            </Link>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
