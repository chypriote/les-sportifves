import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { firstLoad, importPayments, listSeasonsWithForms, setFormSlug } from "../payments.server";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import { createDraftSeason, getDraftSeason, listPastSeasons, publishDraft } from "../seasons.server";
import type { FirstLoadResult } from "../payments.server";
import type { Route } from "./+types/admin-seasons";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { seasons: await listSeasonsWithForms(env.DB), draft: await getDraftSeason(env.DB), past: await listPastSeasons(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const seasonId = formText(form, "seasonId");
  if (intent === "createDraft") {
    const created = await createDraftSeason(env.DB, { startDate: formText(form, "startDate"), endDate: formText(form, "endDate") });
    return "error" in created ? { error: created.error } : { error: undefined };
  }
  if (intent === "publish") {
    const published = await publishDraft(env.DB);
    return "error" in published ? { error: published.error } : { error: undefined };
  }
  if (intent === "setForm") return setFormSlug(env.DB, seasonId, formText(form, "formSlug"));
  if (intent === "firstLoad") {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "noFile" as const };
    return firstLoad(env.DB, seasonId, await file.text());
  }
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
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { seasons, draft, past } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const failed = result && "failed" in result ? (result.failed as FirstLoadResult["failed"]) : [];
  return (
    <Layout>
      <Heading>{t("admin.seasons.title")}</Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("import.done")}: {result.created} / {result.pending} / {result.skipped}
        </p>
      )}
      {failed.length > 0 && (
        <div role="alert">
          <p>{t("firstLoad.failed")}</p>
          <ul>
            {failed.map((f) => (
              <li key={f.line}>
                {t("firstLoad.line")} {f.line}: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <h2>{t("seasons.draft")}</h2>
      {draft ? (
        <>
          <p>
            <Link to={`${prefix}/admin/seasons/draft`}>{draft.name}</Link> ({fmt.date(draft.startDate)} / {fmt.date(draft.endDate)})
          </p>
          <Form method="post">
            <input type="hidden" name="intent" value="publish" />
            <button type="submit">{t("seasons.publish")}</button>
          </Form>
        </>
      ) : (
        <Form method="post">
          <input type="hidden" name="intent" value="createDraft" />
          <label>
            {t("seasons.startDate")} <input type="date" name="startDate" required />
          </label>{" "}
          <label>
            {t("seasons.endDate")} <input type="date" name="endDate" required />
          </label>{" "}
          <button type="submit">{t("seasons.create")}</button>
        </Form>
      )}
      <h2>{t("seasons.past")}</h2>
      <ul>
        {past.map((s) => (
          <li key={s.id}>
            {s.name} ({fmt.date(s.startDate)} / {fmt.date(s.endDate)})
          </li>
        ))}
      </ul>
      <h2>{t("firstLoad.title")}</h2>
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="firstLoad" />
        <label>
          {t("membership.season")}{" "}
          <select name="seasonId">
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          {t("firstLoad.file")} <input type="file" name="file" accept=".csv,text/csv" required />
        </label>{" "}
        <button type="submit">{t("firstLoad.run")}</button>
      </Form>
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
