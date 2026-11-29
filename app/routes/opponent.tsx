import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { FixtureList } from "../components/FixtureList";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { getOpponentPage } from "../fixtures.server";
import { useLang, useT } from "../i18n";
import { requireAdherent } from "../session.server";
import type { Route } from "./+types/opponent";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdherent(request);
  const page = await getOpponentPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return page;
}

export default function Opponent() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponent, fixtures } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>{t("teams.title")}</Link>
      </p>
      <Heading>{opponent.name}</Heading>
      <FixtureList fixtures={fixtures} />
    </Layout>
  );
}
