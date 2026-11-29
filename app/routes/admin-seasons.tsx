import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { importPayments, listSeasonsWithForms, setFormSlug } from "../payments.server";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-seasons";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { seasons: await listSeasonsWithForms(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const seasonId = formText(form, "seasonId");
  if (intent === "setForm") return setFormSlug(env.DB, seasonId, formText(form, "formSlug"));
  if (intent === "import") {
    const client = helloAssoClientFromEnv(env);
    if (!client) return { error: "helloassoNotConfigured" as const };
    try {
      return await importPayments(env.DB, client, seasonId);
    } catch {
      return { error: "helloassoFailed" as const };
    }
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminSeasons() {
  const t = useT();
  const { seasons } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("admin.seasons.title")}</Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("import.done")}: {result.created} / {result.pending} / {result.skipped}
        </p>
      )}
      <ul>
        {seasons.map((s) => (
          <li key={s.id}>
            <strong>{s.name}</strong>
            <Form method="post">
              <input type="hidden" name="seasonId" value={s.id} />
              <label>
                {t("season.helloassoForm")} <input name="formSlug" defaultValue={s.helloassoFormSlug ?? ""} />
              </label>{" "}
              <button type="submit" name="intent" value="setForm">
                {t("save")}
              </button>{" "}
              {s.helloassoFormSlug && (
                <button type="submit" name="intent" value="import">
                  {t("import.run")}
                </button>
              )}
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
