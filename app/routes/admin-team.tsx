import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { KitFields } from "../components/ColourRow";
import { CopyLinkButton } from "../components/CopyLinkButton";
import { Heading } from "../components/Heading";
import { Jerseys, kitBar } from "../components/Jersey";
import { GenderMark, type Gender } from "../components/Marks";
import { useDates } from "../dates";
import { inkOn } from "../kits";
import { langFromPath, useLang, useT } from "../i18n";
import { listTeamFixtures, teamCalendarToken } from "../fixtures.server";
import { formText } from "../form";
import { requireRight } from "../session.server";
import { getAdminTeam, removeTeam, saveTeam, setTeamKits } from "../teams.server";
import type { Route } from "./+types/admin-team";
import { dispatch, useErrorText } from "../action";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const page = await getAdminTeam(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  const token = await teamCalendarToken(env.DB, params.id);
  return {
    ...page,
    fixtures: page.team.format === "seven" ? await listTeamFixtures(env.DB, params.id) : [],
    calendarUrl: token ? `${new URL(request.url).origin}/calendar/team/${token}` : null,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const all = (name: string) => form.getAll(name).map(String);
  return dispatch(form, {
    kits: () => setTeamKits(env.DB, params.id, { home: all("kitHome"), away: all("kitAway") }),
    save: () => saveTeam(env.DB, params.id, { name: formText(form, "name"), kitHome: all("kitHome"), kitAway: all("kitAway"), playerIds: all("playerId"), captainIds: all("captainId") }),
    remove: async () => {
      await removeTeam(env.DB, params.id);
      const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
      return redirect(`${prefix}/admin/teams`);
    },
  });
}

type Person = { id: string; firstName: string; surname: string; phone: string | null; gender: Gender | null; otherTeams: string[] };

const display = (p: Person) => `${p.surname.toUpperCase()} ${p.firstName}`;
const initials = (p: Person) => `${p.firstName[0] ?? ""}${p.surname[0] ?? ""}`.toUpperCase();

function Minus() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M6 12h12" />
    </svg>
  );
}

function Pencil() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 20h4L19 9l-4-4L4 16z" />
    </svg>
  );
}

// Mounted again on every switch of the edit mode, so each edit starts from the saved Team.
function Players({ editing, members, circle }: { editing: boolean; members: Person[]; circle: { background: string; color: string } }) {
  const t = useT();
  const { team, playerIds, captainIds } = useLoaderData<typeof loader>();
  const [ids, setIds] = useState(playerIds);
  const [captains, setCaptains] = useState(captainIds);
  const [search, setSearch] = useState("");
  const shown = editing ? ids : playerIds;
  const people = shown
    .map((id) => members.find((m) => m.id === id))
    .filter((p): p is Person => !!p)
    .sort((a, b) => display(a).localeCompare(display(b), "fr"));
  const max = team.format === "five" ? 1 : 2;
  const query = search.trim().toLowerCase();
  const found = query
    ? members.filter((m) => !ids.includes(m.id) && `${m.firstName} ${m.surname}`.toLowerCase().includes(query)).slice(0, 8)
    : [];
  const mark = (id: string) => (editing ? captains : captainIds).includes(id);
  return (
    <section className="card">
      <h2>{t("teams.players")}</h2>
      {editing && (
        <>
          {ids.map((id) => <input key={`p${id}`} type="hidden" name="playerId" value={id} />)}
          {captains.filter((c) => ids.includes(c)).map((id) => <input key={`c${id}`} type="hidden" name="captainId" value={id} />)}
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder={t("admin.team.addPlayer")} aria-label={t("admin.team.addPlayer")} />
          {query && (
            <ul className="at-search">
              {found.length === 0 && <li className="at-muted">{t("admin.team.noResult")}</li>}
              {found.map((m) => (
                <li key={m.id}>
                  <button type="button" className="secondary" onClick={() => { setIds([...ids, m.id]); setSearch(""); }}>
                    {display(m)}
                    {m.otherTeams.length > 0 && <span className="at-muted"> · {m.otherTeams.join(", ")}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {people.length === 0 ? (
        <p className="at-muted">{t("admin.team.noPlayers")}</p>
      ) : (
        <ul className="at-rows">
          {people.map((p) => (
            <li key={p.id}>
              <span className="initials" style={circle} aria-hidden="true">{initials(p)}</span>
              <span className="at-name">
                {display(p)}
                {p.phone && <span className="at-muted"> · {p.phone}</span>}
              </span>
              {editing ? (
                <>
                  <button
                    type="button"
                    className="secondary icon-button captain-toggle"
                    aria-pressed={mark(p.id)}
                    aria-label={t("teams.captain")}
                    title={t("teams.captain")}
                    disabled={!mark(p.id) && captains.length >= max}
                    onClick={() => setCaptains(mark(p.id) ? captains.filter((c) => c !== p.id) : [...captains, p.id])}
                  >
                    C
                  </button>
                  <button
                    type="button"
                    className="secondary icon-button"
                    aria-label={`${t("admin.team.removePlayer")} : ${display(p)}`}
                    title={t("admin.team.removePlayer")}
                    onClick={() => { setIds(ids.filter((i) => i !== p.id)); setCaptains(captains.filter((c) => c !== p.id)); }}
                  >
                    <Minus />
                  </button>
                </>
              ) : (
                mark(p.id) && <span className="captain-mark" title={t("teams.captain")} role="img" aria-label={t("teams.captain")}>C</span>
              )}
              <GenderMark gender={p.gender} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AdminTeam() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { team, seasonName, members, playerIds, fixtures, calendarUrl } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  // The edit mode ends on its own when a save comes back without an error.
  const [openedAt, setOpenedAt] = useState<{ at: typeof result } | null>(null);
  const editing = openedAt !== null && !(result !== openedAt.at && result && !result.error);
  const [confirming, setConfirming] = useState(false);
  const seven = team.format === "seven";
  const base = team.kitHome?.[0] ?? null;
  const circle = base ? { background: base, color: inkOn(base) } : { background: "var(--nav)", color: "var(--accent)" };
  const error = result?.error;
  return (
    <>
      <p className="teams-back">
        <Link className="back-link" to={`${prefix}/admin/teams`}>‹ {t("teams.title")}</Link>
      </p>
      {error && <p role="alert" className="at-error">{errorText(error)}</p>}
      <Form method="post">
        <input type="hidden" name="intent" value="save" />
        <header className="card at-head">
          <span className="kit-bar" style={kitBar(team.kitHome)} />
          {!editing && <Jerseys format={team.format} home={team.kitHome} away={team.kitAway} size={64} />}
          <div className="at-head-main">
            {editing ? (
              <>
                <label>
                  {t("teams.name")}
                  <input name="name" defaultValue={team.name} required />
                </label>
                <KitFields format={team.format} home={team.kitHome} away={team.kitAway} />
              </>
            ) : (
              <>
                <Heading>{team.name}</Heading>
                <p className="at-meta">
                  <span className="pill neutral">{t(`format.${team.format}`)}</span> <span>{seasonName}</span>
                  <span className="team-count" aria-label={`${t("teams.players")} : ${playerIds.length}`}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
                      <circle cx="8" cy="8" r="6.5" />
                      <path d="m8 4.8 2.6 1.9-1 3H6.4l-1-3z" fill="currentColor" />
                    </svg>
                    {playerIds.length}
                  </span>
                </p>
              </>
            )}
          </div>
        </header>

        <div className="at-columns">
          <div>
            <Players key={String(editing)} editing={editing} members={members} circle={circle} />
          </div>
          <div>
            {seven && (
              <section className="card at-matches">
                <h2>{t("admin.team.matches")}</h2>
                {fixtures.length === 0 && <p className="at-muted">{t("admin.team.noMatches")}</p>}
                <ul>
                  {fixtures.map((f) => (
                    <li key={f.id}>
                      <span className="at-when">
                        {fmt.date(f.date)}
                        {f.kickoff && ` · ${fmt.time(f.kickoff)}`}
                      </span>
                      <span className="at-what">
                        <Link className="muted-link" to={`${prefix}/opponents/${f.opponentId}`}>{f.opponent}</Link>
                        <span className="at-muted"> · {f.field}</span>
                      </span>
                      {f.status === "cancelled" ? (
                        <span className="pill danger">{t("opponent.cancelled")}</span>
                      ) : f.status === "postponed" ? (
                        <span className="pill warn">{t("opponent.postponed")}</span>
                      ) : f.ourScore === null ? (
                        <span className="pill warn">{t("opponent.upcoming")}</span>
                      ) : (
                        <span className="pill">
                          {f.ourScore} - {f.theirScore}
                        </span>
                      )}
                      <Link className="secondary icon-button button" to={`${prefix}/admin/fixtures/${f.id}`} aria-label={t("fixtures.edit")} title={t("fixtures.edit")}>
                        <Pencil />
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link className="button secondary" to={`${prefix}/admin/teams/${team.id}/fixtures/new`}>
                  {t("fixtures.add")}
                </Link>
              </section>
            )}
            {seven && calendarUrl && (
              <section className="card">
                <h2>{t("admin.team.calendar")}</h2>
                <div className="at-copy-line">
                  <input readOnly value={calendarUrl} aria-label={t("admin.team.calendar")} />
                  <CopyLinkButton label={t("admin.team.copyLink")} value={calendarUrl} showLabel />
                </div>
              </section>
            )}
          </div>
        </div>
        <div className="at-bar">
          {editing &&
            (confirming ? (
              <p className="at-confirm">
                <span>{t("admin.team.removeConfirm")}</span>
                <button type="submit" form="remove-team" className="danger-fill">
                  {t("admin.team.removeYes")}
                </button>
                <button type="button" className="secondary" onClick={() => setConfirming(false)}>
                  {t("admin.team.cancel")}
                </button>
              </p>
            ) : (
              <button type="button" className="secondary danger-outline" onClick={() => setConfirming(true)}>
                {t("admin.teams.remove")}
              </button>
            ))}
          {/* Keys: without them React reuses the "Modifier" button node as "Enregistrer" (type submit) during the click, which then submits the form and closes the edit mode. */}
          <div className="at-bar-right">
            {editing ? (
              <>
                <button key="save" type="submit">{t("save")}</button>
                <button key="cancel" type="button" className="secondary" onClick={() => { setOpenedAt(null); setConfirming(false); }}>
                  {t("admin.team.cancel")}
                </button>
              </>
            ) : (
              <button key="edit" type="button" className="secondary" onClick={() => setOpenedAt({ at: result })}>
                {t("admin.team.edit")}
              </button>
            )}
          </div>
        </div>
      </Form>
      <Form method="post" id="remove-team">
        <input type="hidden" name="intent" value="remove" />
      </Form>
    </>
  );
}
