import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { prefixFor, useLang, useT } from "../i18n";
import { requireSessionAccess } from "../session.server";
import { ensureSessions, listSessions } from "../sessions.server";
import type { Route } from "./+types/sessions";

export async function loader({ request }: Route.LoaderArgs) {
  await requireSessionAccess(request);
  await ensureSessions(env.DB);
  return { sessions: await listSessions(env.DB) };
}

export default function Sessions() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { sessions } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("sessions.title")}</Heading>
      <ul>
        {sessions.map((s) => (
          <li key={s.id}>
            <Link to={`${prefix}/sessions/${s.id}`}>{s.date}</Link>
            {s.cancelled ? ` - ${t("sessions.cancelled")}` : ""}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
