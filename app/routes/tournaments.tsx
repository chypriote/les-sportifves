import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { requireAdherent } from "../session.server";
import { currentSeasonId, listParticipantNames } from "../tournaments.server";
import type { Route } from "./+types/tournaments";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdherent(request);
  const seasonId = await currentSeasonId(env.DB);
  return { tournaments: seasonId ? await listParticipantNames(env.DB, seasonId) : [] };
}

export default function Tournaments() {
  const t = useT();
  const { tournaments } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("tournaments.title")}</Heading>
      {tournaments.map((x) => (
        <section key={x.id}>
          <h2>
            {x.date}
            {x.fieldName && ` - ${x.fieldName}`}
          </h2>
          <ul>
            {x.participants.map((name, i) => (
              <li key={i}>{name}</li>
            ))}
          </ul>
        </section>
      ))}
    </Layout>
  );
}
