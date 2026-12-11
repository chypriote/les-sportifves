import { env } from "cloudflare:workers";
import { useState } from "react";
import { useLoaderData } from "react-router";
import { CopyButton } from "../components/CopyButton";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useT } from "../i18n";
import { getCaptainLicences } from "../licences.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/captain-licences";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireRight(request, "licences");
  return getCaptainLicences(env.DB, personId, today());
}

export default function CaptainLicences() {
  const t = useT();
  const { team, others } = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const teamNames = [...new Set(others.flatMap((l) => (l.team ? l.team.split(", ") : [])))].sort((a, b) => a.localeCompare(b, "fr"));
  const needle = query.trim().toLowerCase();
  const shown = others.filter(
    (l) =>
      (!needle || `${l.firstName} ${l.surname}`.toLowerCase().includes(needle) || l.number.toLowerCase().includes(needle)) &&
      (!teamFilter || (l.team?.split(", ") ?? []).includes(teamFilter)),
  );
  return (
    <Layout>
      <PitchBanner title={t("licences.title")} />
      {team && (
        <div className="card licence-card">
          <h2>{team.name}</h2>
          <ul className="licence-lines">
            {team.players.map((l) => (
              <li key={l.number}>
                <span className="licence-name">
                  {l.firstName} {l.surname}
                  <CopyButton text={`${l.firstName} ${l.surname}`} label={t("licences.name")} />
                </span>
                <span className="licence-number">
                  {l.number}
                  <CopyButton text={l.number} label={t("licences.number")} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card licence-card">
        <h2>{t("licences.others")}</h2>
        <div className="licence-tools">
          <label>
            {t("licences.search")}
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>
            {t("licences.team")}
            <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="">{t("licences.allTeams")}</option>
              {teamNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <table>
          <thead>
            <tr>
              <th>{t("licences.name")}</th>
              <th className="licence-team-col">{t("licences.team")}</th>
              <th>{t("licences.number")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.number}>
                <td>
                  <span className="licence-name">
                    {l.firstName} {l.surname}
                    <CopyButton text={`${l.firstName} ${l.surname}`} label={t("licences.name")} />
                  </span>
                  {l.team && <small className="licence-team-small">{l.team}</small>}
                </td>
                <td className="licence-team-col">{l.team}</td>
                <td>
                  <span className="licence-number">
                    {l.number}
                    <CopyButton text={l.number} label={t("licences.number")} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p>{t("licences.noMatch")}</p>}
      </div>
    </Layout>
  );
}
