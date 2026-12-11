import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireRight } from "../session.server";
import { createDraftSeason, getDraftSeason } from "../seasons.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-season-new";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return { hasDraft: !!(await getDraftSeason(env.DB)) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const startDate = formText(form, "startDate");
  const endDate = formText(form, "endDate");
  const created = await createDraftSeason(env.DB, { startDate, endDate });
  if ("error" in created) return { error: created.error, startDate, endDate };
  return redirect(new URL(request.url).pathname.replace(/\/new$/, ""));
}

export default function AdminSeasonNew() {
  const t = useT();
  const errorText = useErrorText();
  const prefix = prefixFor(useLang());
  const { hasDraft } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Link to={`${prefix}/admin/seasons`} className="back-link">
        {t("seasons.back")}
      </Link>
      <PitchBanner title={t("seasons.new")} />
      <div className="card reading">
        {result?.error && <p role="alert">{errorText(result.error)}</p>}
        <Form method="post">
          <label>
            {t("seasons.startDate")} <input type="date" name="startDate" defaultValue={result?.startDate} required />
          </label>
          <label>
            {t("seasons.endDate")} <input type="date" name="endDate" defaultValue={result?.endDate} required />
          </label>
          <p>{t("seasons.copies")}</p>
          <p>{t("seasons.copiesNot")}</p>
          {hasDraft && <p className="season-facts">{t("error.draftExists")}</p>}
          <div className="form-actions season-actions">
            <button type="submit" disabled={hasDraft}>
              {t("seasons.create")}
            </button>
            <Link to={`${prefix}/admin/seasons`} className="button secondary">
              {t("cancel")}
            </Link>
          </div>
        </Form>
      </div>
    </Layout>
  );
}
