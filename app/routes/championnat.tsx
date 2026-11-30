import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { calendarToken, getPublishedChampionnat } from "../championnat.server";
import { CopyLinkButton } from "../components/CopyLinkButton";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import type { Route } from "./+types/championnat";

export async function loader({ request }: Route.LoaderArgs) {
  const { view, personId } = await requireRight(request, "adherent");
  const data = await getPublishedChampionnat(env.DB, view, personId);
  return { ...data, feed: `${new URL(request.url).origin}/championnat/${await calendarToken(env.DB)}/calendar.ics` };
}

export default function Championnat() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { days, teamNames, fieldNames, kits, ownTeamIds, feed } = useLoaderData<typeof loader>();
  const own = new Set(ownTeamIds);
  const team = (id: string) => (
    <span className={own.has(id) ? "team-name own" : "team-name"}>
      <Jersey kit={kits[id] ?? null} size={16} />
      {teamNames[id]}
    </span>
  );
  return (
    <Layout>
      <PitchBanner title={t("championnat.title")} />
      <p className="ical-line">
        <a href={feed}>{t("championnat.ical")}</a>
        <CopyLinkButton label={t("championnat.copyLink")} value={feed} showLabel />
      </p>
      {days.length === 0 && <p>{t("championnat.empty")}</p>}
      <div className="wednesdays">
        {days.map((day) => (
          <section key={day.date} className="card wednesday">
            <h2>{fmt.date(day.date)}</h2>
            {day.cancelled ? (
              <p className="cancelled">{t("championnat.cancelled")}</p>
            ) : (
              <>
                {day.fields.map((field) => (
                  <div key={field.fieldId} className="field-group">
                    {field.games.map((g) => (
                      <div key={g.id} className="fixture-row">
                        <span className="fixture-when">
                          {fmt.time(g.startTime)} <Link to={`${prefix}/fields/${g.fieldId}`}>{fieldNames[g.fieldId]}</Link>
                        </span>
                        <span className="fixture-teams">
                          <span className="home">{team(g.teamA)}</span>
                          <span className="vs">{t("championnat.vs")}</span>
                          <span className="away">{team(g.teamB)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
                {day.byes.length > 0 && (
                  <p className="rest-line">
                    <strong>{t("championnat.rest")}</strong>
                    {day.byes.map((id) => (
                      <span key={id} className={own.has(id) ? "team-name own" : "team-name"}>
                        <Jersey kit={kits[id] ?? null} size={16} />
                        {teamNames[id]}
                      </span>
                    ))}
                  </p>
                )}
              </>
            )}
          </section>
        ))}
      </div>
    </Layout>
  );
}
