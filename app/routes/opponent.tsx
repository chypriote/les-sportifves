import { env } from "cloudflare:workers";
import { Form, Link, useLoaderData } from "react-router";
import { FixtureList } from "../components/FixtureList";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { getOpponentPage, setOpponentArchived } from "../fixtures.server";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { requireAdmin, requireAdherent } from "../session.server";
import type { Route } from "./+types/opponent";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view } = await requireAdherent(request);
  const page = await getOpponentPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return { ...page, isAdmin: view === "admin" };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  if (formText(form, "intent") !== "unarchive") throw new Response("Bad request", { status: 400 });
  await setOpponentArchived(env.DB, params.id, false);
  return null;
}

export default function Opponent() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponent, fixtures, isAdmin } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>{t("teams.title")}</Link>
      </p>
      <Heading>{opponent.name}</Heading>
      {opponent.archived && <p>{t("opponent.archived")}</p>}
      {opponent.archived && isAdmin && (
        <Form method="post">
          <button name="intent" value="unarchive">{t("opponent.unarchive")}</button>
        </Form>
      )}
      <FixtureList fixtures={fixtures} />
    </Layout>
  );
}
