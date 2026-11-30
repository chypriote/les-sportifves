import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { FORMATS } from "../db/schema";
import { KitFields } from "../components/ColourRow";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { langFromPath, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import { createTeam, listAdminTeams, setTeamKits } from "../teams.server";
import type { Route } from "./+types/admin-teams";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const seasonId = new URL(request.url).searchParams.get("season") || undefined;
  return { seasonId: seasonId ?? "", teams: await listAdminTeams(env.DB, seasonId) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const created = await createTeam(env.DB, { name: formText(form, "name"), format: formText(form, "format") }, formText(form, "seasonId") || undefined);
  if ("error" in created) return { error: created.error };
  const kits = await setTeamKits(env.DB, created.id, { home: form.getAll("kitHome").map(String), away: form.getAll("kitAway").map(String) });
  if (kits.error) return { error: kits.error };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  return redirect(`${prefix}/admin/teams/${created.id}`);
}

export default function AdminTeams() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { teams, seasonId } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [format, setFormat] = useState<string>("five");
  return (
    <Layout>
      <Heading>{t("admin.teams.title")}</Heading>
      <ul>
        {teams.map((team) => (
          <li key={team.id}>
            <Link to={`${prefix}/admin/teams/${team.id}`}>{team.name}</Link> ({t(`format.${team.format}`)})
          </li>
        ))}
      </ul>
      <p>
        <Link to={`${prefix}/admin/opponents`}>{t("admin.opponents.title")}</Link>
      </p>
      <h2>{t("admin.teams.add")}</h2>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        <input type="hidden" name="seasonId" value={seasonId} />
        <label>
          {t("teams.name")} <input name="name" required />
        </label>{" "}
        <label>
          {t("teams.format")}{" "}
          <select name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {t(`format.${f}`)}
              </option>
            ))}
          </select>
        </label>
        <KitFields format={format} home={null} away={null} />
        <button type="submit">{t("admin.teams.add")}</button>
      </Form>
    </Layout>
  );
}
