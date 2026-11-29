import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { deleteOpponent, listOpponents, renameOpponent } from "../fixtures.server";
import { useLang, useT } from "../i18n";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-opponents";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { opponents: await listOpponents(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "id");
  if (intent === "rename") return renameOpponent(env.DB, id, formText(form, "name"));
  if (intent === "delete") return deleteOpponent(env.DB, id);
  throw new Response("Bad request", { status: 400 });
}

export default function AdminOpponents() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponents } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/teams`}>{t("admin.teams.title")}</Link>
      </p>
      <Heading>{t("admin.opponents.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {opponents.length === 0 && <p>{t("admin.opponents.empty")}</p>}
      <ul>
        {opponents.map((o) => (
          <li key={o.id}>
            <Form method="post">
              <input type="hidden" name="id" value={o.id} />
              <input name="name" defaultValue={o.name} required aria-label={t("fixtures.opponent")} />{" "}
              <button name="intent" value="rename">{t("save")}</button>{" "}
              {o.fixtureCount === 0 && <button name="intent" value="delete">{t("admin.opponents.delete")}</button>}
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
