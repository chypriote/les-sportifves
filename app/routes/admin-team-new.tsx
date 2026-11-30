import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { KitFields } from "../components/ColourRow";
import { FormBanner } from "../components/FormBanner";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { FORMATS } from "../db/schema";
import { useLang, useT } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import { requireRight } from "../session.server";
import { listTeamSeasons } from "../teams.server";
import type { Route } from "./+types/admin-team-new";

export { action } from "./admin-teams";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const asked = new URL(request.url).searchParams.get("season") || "";
  const seasons = await listTeamSeasons(env.DB);
  const seasonId = seasons.find((s) => s.id === asked)?.id ?? seasons.find((s) => s.isCurrent)?.id ?? "";
  return { seasons, seasonId };
}

export default function AdminTeamNew() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { seasons, seasonId } = useLoaderData<typeof loader>();
  const result = useActionData() as { error: string; values: { name: string; format: string; seasonId: string; kitHome: string[]; kitAway: string[] } } | undefined;
  const values = result?.values;
  const [format, setFormat] = useState(values?.format ?? "five");
  const nameError = result?.error === "teamName";
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/teams`}>‹ {t("teams.title")}</Link>
      </p>
      <PitchBanner title={t("admin.teams.new")} />
      <div className="card">
        {result && <FormBanner>{t(`error.${result.error}` as MessageKey)}</FormBanner>}
        <Form method="post" noValidate>
          <label>
            {t("teams.name")}
            <input name="name" defaultValue={values?.name ?? ""} aria-invalid={nameError} className={nameError ? "invalid" : undefined} />
          </label>
          {nameError && <p className="field-error">{t("error.teamName")}</p>}
          <label>
            {t("teams.format")}
            <select name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {t(`teams.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("teams.season")}
            <select name="seasonId" defaultValue={values?.seasonId || seasonId}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <KitFields format={format} home={values?.kitHome ?? null} away={values?.kitAway ?? null} />
          <p className="form-actions">
            <button type="submit">{t("admin.teams.add")}</button>
          </p>
        </Form>
      </div>
    </Layout>
  );
}
