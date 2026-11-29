import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { calendarToken, getPublishedChampionnat } from "../championnat.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { requireAdherent } from "../session.server";
import type { Route } from "./+types/championnat";

export async function loader({ request }: Route.LoaderArgs) {
  const { view } = await requireAdherent(request);
  const data = await getPublishedChampionnat(env.DB, view);
  return { ...data, feed: `${new URL(request.url).origin}/championnat/${await calendarToken(env.DB)}/calendar.ics` };
}

export default function Championnat() {
  const t = useT();
  const fmt = useDates();
  const { fixtures, cancelled, teamNames, fieldNames, feed } = useLoaderData<typeof loader>();
  const dates = [...new Set([...fixtures.map((g) => g.date), ...cancelled])].sort();
  return (
    <Layout>
      <Heading>{t("championnat.title")}</Heading>
      <p>
        {t("championnat.ical")} : <a href={feed}>{feed}</a>
      </p>
      {dates.length === 0 && <p>{t("championnat.empty")}</p>}
      {dates.map((date) => (
        <section key={date}>
          <h2>{fmt.date(date)}</h2>
          {cancelled.includes(date) ? (
            <p>{t("championnat.cancelled")}</p>
          ) : (
            <ul>
              {fixtures
                .filter((g) => g.date === date)
                .map((g) => (
                  <li key={g.id}>
                    {fmt.time(g.startTime)} {fieldNames[g.fieldId]}: {teamNames[g.teamA]} - {teamNames[g.teamB]}
                  </li>
                ))}
            </ul>
          )}
        </section>
      ))}
    </Layout>
  );
}
