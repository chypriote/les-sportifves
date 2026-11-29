import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useLang, useT } from "../i18n";
import { FixtureList } from "../components/FixtureList";
import { listTeamFixtures } from "../fixtures.server";
import { requireAdherent, today } from "../session.server";
import { getTeamPage } from "../teams.server";
import type { Route } from "./+types/team";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { personId } = await requireAdherent(request);
  const team = await getTeamPage(env.DB, today(), params.id, personId);
  if (!team) throw new Response("Not found", { status: 404 });
  return { ...team, fixtures: team.format === "seven" ? await listTeamFixtures(env.DB, team.id) : [] };
}

export default function Team() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const team = useLoaderData<typeof loader>();
  const phone = (p: { phone: string | null }) => (p.phone ? ` - ${p.phone}` : "");
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>{t("teams.title")}</Link>
      </p>
      <Heading>{team.name}</Heading>
      <p>{t(`format.${team.format}`)}</p>
      <p>
        {t("teams.captain")} : {team.captain ? `${team.captain.name}${phone(team.captain)}` : "-"}
      </p>
      <ul>
        {team.players.map((p) => (
          <li key={p.id}>
            {p.name}
            {phone(p)}
          </li>
        ))}
      </ul>
      {team.format === "seven" && <FixtureList fixtures={team.fixtures} />}
    </Layout>
  );
}
