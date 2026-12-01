import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { FORMATS } from "../db/schema";
import { Jerseys, kitBar } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PlayerCount } from "../components/PlayerCount";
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
                  <PlayerCount count={team.players.length} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Layout>
  );
}
