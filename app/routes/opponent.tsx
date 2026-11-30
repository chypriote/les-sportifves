import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { getOpponentPage } from "../fixtures.server";
import { useLang, useT } from "../i18n";
import { requireAdherent } from "../session.server";
import type { Route } from "./+types/opponent";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdherent(request);
  const page = await getOpponentPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return page;
}

type Row = ReturnType<typeof useLoaderData<typeof loader>>["seasons"][number]["fixtures"][number];

function State({ row }: { row: Row }) {
  const t = useT();
  if (row.status === "cancelled") return <span className="pill neutral">{t("opponent.cancelled")}</span>;
  if (row.status === "postponed") return <span className="pill warn">{t("opponent.postponed")}</span>;
  if (row.ourScore === null) return <span className="pill warn">{t("opponent.upcoming")}</span>;
  return (
    <span className="pill">
      {row.ourScore} - {row.theirScore}
    </span>
  );
}

export default function Opponent() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponent, record, seasons } = useLoaderData<typeof loader>();
  const counts = [
    ["played", record.played],
    ["wins", record.wins],
    ["draws", record.draws],
    ["losses", record.losses],
  ] as const;
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/teams`}>‹ {t("teams.title")}</Link>
      </p>
      <PitchBanner title={opponent.name}>
        <div className="opponent-line">
          <span className="opponent-jerseys">
            <Jersey kit={opponent.kitHome} size={40} />
            <Jersey kit={opponent.kitAway} size={24} />
          </span>
          <span>{t("opponent.line")}</span>
          {opponent.archived && <span className="pill neutral">{t("opponent.archived")}</span>}
        </div>
      </PitchBanner>
      <dl className="opponent-record">
        {counts.map(([key, n]) => (
          <div key={key}>
            <dd>{n}</dd>
            <dt>{t(`opponent.${key}`)}</dt>
          </div>
        ))}
      </dl>
      {seasons.length === 0 && <p>{t("opponent.empty")}</p>}
      {seasons.map((s) => (
        <section key={s.id} className="card opponent-season">
          <h2>
            {s.name}
            {s.group && ` · ${t("opponent.group")} ${s.group}`}
          </h2>
          <table>
            <thead>
              <tr>
                <th>{t("opponent.date")}</th>
                <th>{t("opponent.team")}</th>
                <th>{t("opponent.field")}</th>
                <th>{t("opponent.result")}</th>
              </tr>
            </thead>
            <tbody>
              {s.fixtures.map((f) => (
                <tr key={f.id}>
                  <td>{fmt.date(f.date)}</td>
                  <td>{f.team}</td>
                  <td>
                    <Link className="muted-link" to={`${prefix}/fields/${f.fieldId}`}>
                      {f.field}
                    </Link>
                  </td>
                  <td>
                    <State row={f} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="opponent-list">
            {s.fixtures.map((f) => (
              <li key={f.id}>
                <span>{fmt.date(f.date)}</span>
                <State row={f} />
                <strong>{f.team}</strong>
                <Link className="muted-link" to={`${prefix}/fields/${f.fieldId}`}>
                  {f.field}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Layout>
  );
}
