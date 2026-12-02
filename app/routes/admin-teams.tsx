import { env } from "cloudflare:workers";
import { IconButton } from "../components/IconButton";
import { useState } from "react";
import { Link, Outlet, redirect, useLoaderData, useParams } from "react-router";
import { EmptyList } from "../components/EmptyList";
import { ArchiveIcon } from "../components/RoleIcons";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { PlayerCount } from "../components/PlayerCount";
import { FORMATS } from "../db/schema";
import { formText } from "../form";
import { langFromPath, useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { createTeam, listAdminTeams, setTeamKits, type AdminTeam } from "../teams.server";
import type { Route } from "./+types/admin-teams";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const url = new URL(request.url);
  const seasonId = url.searchParams.get("season") || undefined;
  const showPast = url.searchParams.get("past") === "1";
  const all = await listAdminTeams(env.DB, seasonId, true);
  // The archive icon only shows when there is a past Team to see.
  return { seasonId: seasonId ?? "", showPast, hasPast: all.some((t) => t.past), teams: showPast ? all : all.filter((t) => !t.past) };
}

// Creates a Team. The form is on /admin/teams/new; typed values come back with an error.
export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const values = {
    name: formText(form, "name"),
    format: formText(form, "format"),
    seasonId: formText(form, "seasonId"),
    kitHome: form.getAll("kitHome").map(String),
    kitAway: form.getAll("kitAway").map(String),
  };
  const created = await createTeam(env.DB, values, values.seasonId || undefined);
  if ("error" in created) return { error: created.error, values };
  const kits = await setTeamKits(env.DB, created.id, { home: values.kitHome, away: values.kitAway });
  if (kits.error) return { error: kits.error, values };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  return redirect(`${prefix}/admin/teams/${created.id}`);
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

function PastSeasonMark({ label }: { label: string }) {
  return (
    <span className="archive-icon" role="img" aria-label={label} data-tip={label}>
      <ArchiveIcon />
    </span>
  );
}

function Captains({ team }: { team: AdminTeam }) {
  const t = useT();
  if (!team.captains.length) return <>-</>;
  return (
    <>
      {team.captains.map((name) => (
        <span key={name} className="team-captain-line">
          <span className="captain-mark" title={t("teams.captain")}>
            C
          </span>{" "}
          {name}
        </span>
      ))}
    </>
  );
}

export default function AdminTeams() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { teams, seasonId, showPast, hasPast } = useLoaderData<typeof loader>();
  const selectedId = useParams().id;
  const [search, setSearch] = useState("");
  const shown = teams.filter((team) => plain(team.name).includes(plain(search.trim())));
  const newPath = `${prefix}/admin/teams/new${seasonId ? `?season=${seasonId}` : ""}`;
  const togglePath = `${prefix}/admin/teams${showPast ? "" : "?past=1"}`;
  const toggleLabel = t(showPast ? "admin.teams.hidePast" : "admin.teams.showPast");
  const keep = showPast ? "?past=1" : "";
  return (
    <Layout>
      <PitchBanner
        title={t("teams.title")}
        actions={
          <Link className="button" to={newPath}>
            <span aria-hidden="true">+</span>
            <span className="label">{t("admin.teams.new")}</span>
            <span className="sr-only">{t("admin.teams.new")}</span>
          </Link>
        }
      />
      <div className="teams-split" data-detail={selectedId ? "" : undefined}>
        <div className="teams-list">
          <div className="tool-line">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("admin.teams.search")} aria-label={t("admin.teams.search")} />
            {(hasPast || showPast) && (
              <IconButton label={toggleLabel} to={togglePath} aria-current={showPast ? "true" : undefined}>
                <ArchiveIcon />
              </IconButton>
            )}
          </div>
          {shown.length === 0 && <EmptyList columns={[t("teams.name"), t("teams.captain")]} text={t("teams.empty")} action={{ to: newPath, label: t("admin.teams.new") }} />}
          {FORMATS.map((format) => {
            const group = shown.filter((team) => team.format === format);
            if (!group.length) return null;
            return (
              <section key={format} className="team-group">
                <h2>
                  {t(`teams.${format}`)} <span className="count">{group.length}</span>
                </h2>
                <ul className="team-rows">
                  {group.map((team) => (
                    <li key={team.id} aria-selected={team.id === selectedId ? "true" : undefined}>
                      <Link to={`${prefix}/admin/teams/${team.id}${keep}`}>
                        <Jersey kit={team.kitHome} size={40} />
                        <span className="team-row-main">
                          <span className="team-row-name">
                            {team.past && <PastSeasonMark label={t("admin.teams.pastSeason")} />}
                            {team.name}
                          </span>
                          <span className="team-captain">
                            <Captains team={team} />
                          </span>
                        </span>
                        <PlayerCount count={team.playerCount} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="teams-detail">{selectedId ? <Outlet key={selectedId} /> : <p className="at-muted teams-empty">{t("admin.teams.select")}</p>}</div>
      </div>
    </Layout>
  );
}
