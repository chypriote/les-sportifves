import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { deleteOpponent, listOpponents, renameOpponent, setOpponentArchived } from "../fixtures.server";
import { useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-opponents";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const showArchived = new URL(request.url).searchParams.get("archived") === "1";
  return { showArchived, opponents: await listOpponents(env.DB, showArchived) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "id");
  if (intent === "rename") return renameOpponent(env.DB, id, formText(form, "name"));
  if (intent === "archive") return setOpponentArchived(env.DB, id, true);
  if (intent === "unarchive") return setOpponentArchived(env.DB, id, false);
  if (intent === "delete") return deleteOpponent(env.DB, id);
  throw new Response("Bad request", { status: 400 });
}

export default function AdminOpponents() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponents, showArchived } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/teams`}>{t("admin.teams.title")}</Link>
      </p>
      <Heading>{t("admin.opponents.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <p>
        <Link to={showArchived ? `${prefix}/admin/opponents` : `${prefix}/admin/opponents?archived=1`}>
          {t(showArchived ? "admin.opponents.hideArchived" : "admin.opponents.showArchived")}
        </Link>
      </p>
      {opponents.length === 0 && <p>{t("admin.opponents.empty")}</p>}
      <ul>
        {opponents.map((o) => (
          <li key={o.id}>
            <Form method="post">
              <input type="hidden" name="id" value={o.id} />
              <Link to={`${prefix}/opponents/${o.id}`}>{o.name}</Link>
              {o.archived && <> ({t("opponent.archived")})</>}{" "}
              <input name="name" defaultValue={o.name} required aria-label={t("fixtures.opponent")} />{" "}
              <button name="intent" value="rename">{t("save")}</button>{" "}
              {o.archived ? (
                <button name="intent" value="unarchive">{t("opponent.unarchive")}</button>
              ) : (
                <button name="intent" value="archive">{t("opponent.archive")}</button>
              )}{" "}
              {o.fixtureCount === 0 && <button name="intent" value="delete">{t("admin.opponents.delete")}</button>}
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
