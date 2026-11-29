import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useLang, useT } from "../i18n";
import { requireAdherent, today } from "../session.server";
import { listTeams } from "../teams.server";
import type { Route } from "./+types/teams";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdherent(request);
  return { teams: await listTeams(env.DB, today()) };
}

export default function Teams() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { teams } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("teams.title")}</Heading>
      <p>
        <Link to={`${prefix}/championnat`}>{t("championnat.title")}</Link>
      </p>
      {teams.length === 0 && <p>{t("teams.empty")}</p>}
      {teams.map((team) => (
        <section key={team.id}>
          <h2>
            <Link to={`${prefix}/teams/${team.id}`}>{team.name}</Link> ({t(`format.${team.format}`)})
          </h2>
          <p>
            {t("teams.captain")} : {team.captain?.name ?? "-"}
          </p>
          <ul>
            {team.players.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ul>
        </section>
      ))}
    </Layout>
  );
}
