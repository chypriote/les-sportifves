import { env } from "cloudflare:workers";
import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { listFull, listShortForm } from "../adherents.server";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import type { Route } from "./+types/adherents";
import { today } from "../seasons.server";

// An Admin gets every field; an Adherent gets the short form only, so nothing else leaves the server.
export async function loader({ request }: Route.LoaderArgs) {
  const { view, personId } = await requireRight(request, "adherent");
  if (view === "admin") return { full: true as const, rows: await listFull(env.DB, today()) };
  return { full: false as const, rows: await listShortForm(env.DB, today(), personId) };
}

type Row = { id: string; name: string; to?: string; phone: string | null; teams: string[] };

export default function Adherents() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const data = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [byTeam, setByTeam] = useState(false);

  const all: Row[] = data.full
    ? data.rows.map((p) => ({ id: p.id, name: `${p.firstName} ${p.surname}`, to: `${prefix}/admin/people/${p.id}`, phone: p.phone ?? null, teams: p.teams }))
    : data.rows.map((p) => ({
        id: p.id,
        name: p.name,
        phone: p.phone ?? (p.phoneLast4 ? `${t("adherents.phoneHidden")} ${p.phoneLast4}` : null),
        teams: p.teams,
      }));
  const teamNames = [...new Set(all.flatMap((r) => r.teams))].sort((a, b) => a.localeCompare(b));
  const needle = query.trim().toLowerCase();
  const rows = all.filter((r) => (!team || r.teams.includes(team)) && (!needle || r.name.toLowerCase().includes(needle)));
  const groups = (team ? [team] : teamNames).map((name) => ({ name, players: rows.filter((r) => r.teams.includes(name)) })).filter((g) => g.players.length);
  const person = (r: Row) => (r.to ? <Link to={r.to}>{r.name}</Link> : r.name);

  return (
    <Layout>
      <PitchBanner title={t("adherents.title")} />
      {all.length === 0 ? (
        <EmptyList
          columns={[t("adherents.colName"), t("adherents.colTeams")]}
          text={t("adherents.empty")}
          action={data.full ? { to: `${prefix}/admin/people`, label: t("adherents.add") } : undefined}
        />
      ) : (
        <>
          <div className="tool-line">
            <input type="search" aria-label={t("adherents.search")} placeholder={t("adherents.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <select aria-label={t("adherents.team")} value={team} onChange={(e) => setTeam(e.target.value)}>
              <option value="">{t("adherents.allTeams")}</option>
              {teamNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="view-toggle" role="group" aria-label={t("adherents.view")}>
              <button type="button" aria-pressed={!byTeam} aria-label={t("adherents.viewList")} onClick={() => setByTeam(false)}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2 4h12M2 8h12M2 12h12" />
                </svg>
              </button>
              <button type="button" aria-pressed={byTeam} aria-label={t("adherents.viewTeams")} onClick={() => setByTeam(true)}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor">
                  <circle cx="5" cy="5" r="2" />
                  <circle cx="11" cy="5" r="2" />
                  <path d="M1 13c0-3 1.8-4.5 4-4.5s4 1.5 4 4.5zM7 13c0-3 1.8-4.5 4-4.5s4 1.5 4 4.5z" />
                </svg>
              </button>
            </div>
          </div>
          {rows.length === 0 && <p className="mute">{t("adherents.noMatch")}</p>}
          {byTeam ? (
            <ul className="team-cards">
              {groups.map((g) => (
                <li key={g.name} className="team-card adherent-team">
                  <div>
                    <h2>
                      {g.name} <span className="count">{g.players.length}</span>
                    </h2>
                    <ul className="adherent-players">
                      {g.players.map((r) => (
                        <li key={r.id}>
                          <span>{person(r)}</span>
                          {r.phone && <span className="mute">{r.phone}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            rows.length > 0 && (
              <table className="adherent-table">
                <thead>
                  <tr>
                    <th>{t("adherents.colName")}</th>
                    <th>{t("adherents.colTeams")}</th>
                    <th>{t("adherents.colPhone")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{person(r)}</td>
                      <td>{r.teams.join(", ")}</td>
                      <td>{r.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </>
      )}
    </Layout>
  );
}
