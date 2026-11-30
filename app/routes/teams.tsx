import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { FORMATS } from "../db/schema";
import { Jerseys, kitBar } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { listTeams } from "../teams.server";
import type { Route } from "./+types/teams";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "adherent");
  return { teams: await listTeams(env.DB, today()) };
}

export default function Teams() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { teams } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner title={t("teams.title")} />
      {teams.length === 0 && <p>{t("teams.empty")}</p>}
      {FORMATS.map((format) => {
        const group = teams.filter((team) => team.format === format);
        if (!group.length) return null;
        return (
          <section key={format} className="team-group">
            <h2>
              {t(`teams.${format}`)} <span className="count">{group.length}</span>
            </h2>
            <ul className="team-cards">
              {group.map((team) => (
                <li key={team.id} className="team-card">
                  <span className="kit-bar" style={kitBar(team.kitHome)} />
                  <Jerseys format={team.format} home={team.kitHome} away={team.kitAway} />
                  <div>
                    <Link to={`${prefix}/teams/${team.id}`}>{team.name}</Link>
                    {[team.captain, team.secondCaptain].map(
                      (c, i) =>
                        (c || i === 0) && (
                          <p key={i} className="team-captain">
                            {c ? (
                              <>
                                <span className="captain-mark" title={t("teams.captain")}>C</span> {c.name}
                              </>
                            ) : (
                              "-"
                            )}
                          </p>
                        ),
                    )}
                  </div>
                  <span className="team-count" aria-label={`${t("teams.players")} : ${team.players.length}`}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
                      <circle cx="8" cy="8" r="6.5" />
                      <path d="m8 4.8 2.6 1.9-1 3H6.4l-1-3z" fill="currentColor" />
                    </svg>
                    {team.players.length}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Layout>
  );
}
