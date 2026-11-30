import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { prefixFor, useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { splitTournaments } from "../tournaments";
import { listParticipantNames } from "../tournaments.server";
import type { Route } from "./+types/tournaments";
import { currentSeasonId, today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "adherent");
  const seasonId = await currentSeasonId(env.DB);
  return splitTournaments(seasonId ? await listParticipantNames(env.DB, seasonId) : [], today());
}

type Row = Route.ComponentProps["loaderData"]["earlier"][number];

function FieldLink({ row }: { row: Row }) {
  const prefix = prefixFor(useLang());
  if (!row.fieldName) return null;
  return row.fieldId ? (
    <Link className="field-link" to={`${prefix}/fields/${row.fieldId}`}>
      {row.fieldName}
    </Link>
  ) : (
    <span className="field-link">{row.fieldName}</span>
  );
}

function Chips({ names }: { names: string[] }) {
  return (
    <ul className="chips">
      {names.map((name, i) => (
        <li key={i} className="chip">
          {name}
        </li>
      ))}
    </ul>
  );
}

export default function Tournaments() {
  const t = useT();
  const fmt = useDates();
  const { next, last, earlier } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner title={t("tournaments.title")} />
      {next && (
        <section>
          <h2>{t("tournaments.next")}</h2>
          <div className="card next-card">
            <span className="pill">{t("tournaments.pill")}</span>
            <h3>{fmt.date(next.date)}</h3>
            <FieldLink row={next} />
            {next.registrationFormSlug && <p className="note">{t("tournaments.open")}</p>}
          </div>
        </section>
      )}
      {last && (
        <section>
          <h2>{t("tournaments.last")}</h2>
          <div className="card">
            <h3>{fmt.date(last.date)}</h3>
            <FieldLink row={last} />
            <Chips names={last.participants} />
          </div>
        </section>
      )}
      {earlier.length > 0 && (
        <section>
          <h2>{t("tournaments.earlier")}</h2>
          {earlier.map((x) => (
            <details key={x.id}>
              <summary>
                <span>{fmt.date(x.date)}</span>
                <span className="count">
                  {x.participants.length} {t("tournaments.count")}
                </span>
              </summary>
              <Chips names={x.participants} />
            </details>
          ))}
        </section>
      )}
    </Layout>
  );
}
