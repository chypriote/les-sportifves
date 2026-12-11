import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { getTeamChampionnat } from "../championnat.server";
import { Heading } from "../components/Heading";
import { Jerseys, kitBar } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { listTeamFixtures, teamCalendarToken } from "../fixtures.server";
import { inkOn } from "../kits";
import { requireRight } from "../session.server";
import { getTeamPage } from "../teams.server";
import type { Route } from "./+types/team";
import { today } from "../seasons.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view, personId } = await requireRight(request, "adherent");
  const day = today();
  const team = await getTeamPage(env.DB, day, params.id, personId, view === "admin");
  if (!team) throw new Response("Not found", { status: 404 });
  const seven = team.format === "seven";
  const isCaptain = [team.captain, team.secondCaptain].some((c) => c?.id === personId);
  const token = seven && (view === "admin" || isCaptain) ? await teamCalendarToken(env.DB, team.id) : null;
  return {
    ...team,
    today: day,
    fixtures: seven ? await listTeamFixtures(env.DB, team.id) : [],
    championnat: await getTeamChampionnat(env.DB, view, team.id),
    calendarUrl: token ? `${new URL(request.url).origin}/calendar/team/${token}` : null,
  };
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

export default function Team() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const team = useLoaderData<typeof loader>();
  const colour = team.kitHome?.[0];
  const circle = colour ? { background: colour, color: inkOn(colour) } : undefined;
  const captains = [team.captain, team.secondCaptain].filter((c) => c !== null);
  const people = [...captains.map((c) => ({ ...c, captain: true })), ...team.players.filter((p) => !captains.some((c) => c.id === p.id)).map((p) => ({ ...p, captain: false }))];
  const matches = [
    ...team.fixtures.map((f) => ({ id: f.id, opponentId: f.opponentId, date: f.date, time: f.kickoff, opponent: f.opponent, field: f.field, score: f.ourScore === null ? null : `${f.ourScore}-${f.theirScore}` })),
    ...(team.championnat?.fixtures ?? []).map((g) => ({ id: g.id, opponentId: null, date: g.date, time: g.startTime, opponent: g.opponent, field: g.fieldName, score: null })),
  ];
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>‹ {t("teams.title")}</Link>
      </p>
      <header className="team-header card">
        <span className="kit-bar" style={kitBar(team.kitHome)} />
        <Jerseys format={team.format} home={team.kitHome} away={team.kitAway} />
        <div>
          <Heading>{team.name}</Heading>
          <p className="team-meta">
            <span className="pill neutral">{t(`teams.${team.format}`)}</span> {team.season} · {team.players.length} {t("teams.players").toLowerCase()}
          </p>
        </div>
      </header>
      <div className="team-columns">
        <section>
          <h2>{t("teams.playerList")}</h2>
          <ul className="team-people">
            {people.map((p) => (
              <li key={p.id}>
                <span className="initials" style={circle}>
                  {initials(p.name)}
                </span>
                <span className="team-person-name">{p.name}</span>
                {p.captain && (
                  <span className="captain-mark" title={t("teams.captain")}>
                    C
                  </span>
                )}
                {p.phone && <span className="team-phone">{p.phone}</span>}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>{t("teams.matches")}</h2>
          {matches.length === 0 ? (
            <p>{t("teams.noMatches")}</p>
          ) : (
            <ul className="team-matches">
              {matches.map((m) => (
                <li key={m.id}>
                  <span>
                    {fmt.date(m.date)} {m.time && fmt.time(m.time)}
                  </span>
                  <span>
                    {m.opponentId ? <Link to={`${prefix}/opponents/${m.opponentId}`}>{m.opponent}</Link> : m.opponent} <span className="team-field">{m.field}</span>
                  </span>
                  <span className="team-score">{m.score ?? (m.date >= team.today ? t("teams.upcoming") : "")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {team.calendarUrl && (
        <section className="team-calendar">
          <h2>{t("teams.calendarTitle")}</h2>
          <p className="copy-line">
            <a href={team.calendarUrl}>{team.calendarUrl}</a>
            <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(team.calendarUrl!)}>
              {t("teams.copyLink")}
            </button>
          </p>
        </section>
      )}
    </Layout>
  );
}
