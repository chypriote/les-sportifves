import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { getTeamChampionnat } from "../championnat.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { FixtureList } from "../components/FixtureList";
import { listTeamFixtures, teamCalendarToken } from "../fixtures.server";
import { requireAdherent, today } from "../session.server";
import { getTeamPage } from "../teams.server";
import type { Route } from "./+types/team";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view, personId } = await requireAdherent(request);
  const team = await getTeamPage(env.DB, today(), params.id, personId);
  if (!team) throw new Response("Not found", { status: 404 });
  const seven = team.format === "seven";
  const token = seven && (view === "admin" || team.captain?.id === personId || team.secondCaptain?.id === personId) ? await teamCalendarToken(env.DB, team.id) : null;
  return {
    ...team,
    fixtures: seven ? await listTeamFixtures(env.DB, team.id) : [],
    championnat: await getTeamChampionnat(env.DB, view, team.id),
    calendarUrl: token ? `${new URL(request.url).origin}/calendar/team/${token}` : null,
  };
}

export default function Team() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const team = useLoaderData<typeof loader>();
  const phone = (p: { phone: string | null }) => (p.phone ? ` - ${p.phone}` : "");
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>{t("teams.title")}</Link>
      </p>
      <Heading>{team.name}</Heading>
      <p>{t(`format.${team.format}`)}</p>
      {[team.captain, team.secondCaptain].map((c, i) => (
        (c || i === 0) && (
          <p key={i}>
            {t("teams.captain")} : {c ? `${c.name}${phone(c)}` : "-"}
          </p>
        )
      ))}
      <ul>
        {team.players.map((p) => (
          <li key={p.id}>
            {p.name}
            {phone(p)}
          </li>
        ))}
      </ul>
      {team.calendarUrl && (
        <p>
          {t("teams.calendar")} : <a href={team.calendarUrl}>{team.calendarUrl}</a>
        </p>
      )}
      {team.format === "seven" && <FixtureList fixtures={team.fixtures} />}
      {team.championnat && (
        <>
          <h2>{t("championnat.title")}</h2>
          <ul>
            {team.championnat.fixtures.map((g) => (
              <li key={g.id}>
                {fmt.date(g.date)} {fmt.time(g.startTime)} {g.fieldName}: {g.opponent}
              </li>
            ))}
          </ul>
          <h3>{t("championnat.byes")}</h3>
          <ul>
            {team.championnat.byes.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </>
      )}
    </Layout>
  );
}
