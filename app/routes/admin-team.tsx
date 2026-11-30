import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { KitFields } from "../components/ColourRow";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { langFromPath, useLang, useT } from "../i18n";
import { FixtureList } from "../components/FixtureList";
import { listTeamFixtures, teamCalendarToken } from "../fixtures.server";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import { getAdminTeam, removeTeam, renameTeam, setCaptain, setPlayers, setSecondCaptain, setTeamKits } from "../teams.server";
import type { Route } from "./+types/admin-team";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const page = await getAdminTeam(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  const token = await teamCalendarToken(env.DB, params.id);
  return {
    ...page,
    fixtures: page.team.format === "seven" ? await listTeamFixtures(env.DB, params.id) : [],
    calendarUrl: token ? `${new URL(request.url).origin}/calendar/team/${token}` : null,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "rename") return renameTeam(env.DB, params.id, formText(form, "name"));
  if (intent === "kits") return setTeamKits(env.DB, params.id, { home: form.getAll("kitHome").map(String), away: form.getAll("kitAway").map(String) });
  if (intent === "captain") return setCaptain(env.DB, params.id, formText(form, "captainId") || null);
  if (intent === "secondCaptain") return setSecondCaptain(env.DB, params.id, formText(form, "captainId") || null);
  if (intent === "players") return setPlayers(env.DB, params.id, form.getAll("playerId").map(String));
  if (intent === "remove") {
    await removeTeam(env.DB, params.id);
    const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
    return redirect(`${prefix}/admin/teams`);
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminTeam() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { team, members, playerIds, fixtures, calendarUrl } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/teams`}>{t("admin.teams.title")}</Link>
      </p>
      <Heading>{team.name}</Heading>
      <p>{t(`format.${team.format}`)}</p>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}

      <Form method="post">
        <input type="hidden" name="intent" value="rename" />
        <label>
          {t("teams.name")} <input name="name" defaultValue={team.name} required />
        </label>{" "}
        <button type="submit">{t("save")}</button>
      </Form>

      <Form method="post">
        <input type="hidden" name="intent" value="kits" />
        <KitFields format={team.format} home={team.kitHome} away={team.kitAway} />
        <button type="submit">{t("save")}</button>
      </Form>

      <h2>{t("teams.captain")}</h2>
      <Form method="post">
        <input type="hidden" name="intent" value="captain" />
        <select name="captainId" defaultValue={team.captainId ?? ""}>
          <option value="">-</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.firstName} {m.surname}
            </option>
          ))}
        </select>{" "}
        <button type="submit">{t("save")}</button>
      </Form>

      {team.format === "seven" && (
        <>
          <h2>{t("teams.secondCaptain")}</h2>
          <Form method="post">
            <input type="hidden" name="intent" value="secondCaptain" />
            <select name="captainId" defaultValue={team.captain2Id ?? ""}>
              <option value="">-</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.firstName} {m.surname}
                </option>
              ))}
            </select>{" "}
            <button type="submit">{t("save")}</button>
          </Form>
        </>
      )}

      <h2>{t("teams.players")}</h2>
      <Form method="post">
        <input type="hidden" name="intent" value="players" />
        <ul>
          {members.map((m) => (
            <li key={m.id}>
              <label>
                <input type="checkbox" name="playerId" value={m.id} defaultChecked={playerIds.includes(m.id)} /> {m.firstName}{" "}
                {m.surname}
              </label>
            </li>
          ))}
        </ul>
        <button type="submit">{t("save")}</button>
      </Form>

      {team.format === "seven" && (
        <>
          {calendarUrl && (
            <p>
              {t("teams.calendar")} : <a href={calendarUrl}>{calendarUrl}</a>
            </p>
          )}
          <FixtureList fixtures={fixtures} editPrefix={`${prefix}/admin/fixtures`} />
          <p>
            <Link to={`${prefix}/admin/teams/${team.id}/fixtures/new`}>{t("fixtures.add")}</Link>
          </p>
        </>
      )}

      <Form method="post">
        <input type="hidden" name="intent" value="remove" />
        <button type="submit">{t("admin.teams.remove")}</button>
      </Form>
    </Layout>
  );
}
