import { env } from "cloudflare:workers";
import { IconButton } from "../components/IconButton";
import { useEffect, useState, type ReactNode } from "react";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import {
  createFsgtTournament,
  fetchFsgt,
  fsgtTournament,
  getFsgtCalendar,
  listFsgtAliases,
  listSeasonOptions,
  recordOptions,
  setFsgtPublished,
  updateFromFsgt,
  updateFsgtAlias,
  updateFsgtTournament,
  type FsgtAnswers,
  type FsgtOutcome,
} from "../fsgt.server";
import { formText } from "../form";
import type { RankingEntry as Ranking } from "../fsgt";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import type { Route } from "./+types/calendar-seven";
import { today } from "../seasons.server";
import { dispatch, useErrorText } from "../action";

// /admin/calendrier-foot-7 is the Admin page; /calendrier-foot-7 is the page Adherents see, Admins included.
const isAdminPath = (pathname: string) => pathname.replace(/^\/en(?=\/)/, "").startsWith("/admin/");

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const isAdmin = isAdminPath(url.pathname);
  const { personId } = await requireRight(request, isAdmin ? "admin" : "adherent");
  const data = await getFsgtCalendar(env.DB, { personId, isAdmin, tournamentId: url.searchParams.get("t"), teamId: url.searchParams.get("team") || null });
  const editing = isAdmin && url.searchParams.has("edit");
  const edited = editing && url.searchParams.get("edit") ? await fsgtTournament(env.DB, url.searchParams.get("edit")!) : null;
  return {
    ...data,
    today: today(),
    isAdmin,
    teamFilter: url.searchParams.get("team") || "",
    editing,
    edited,
    seasons: editing ? await listSeasonOptions(env.DB) : [],
    aliases: isAdmin ? await listFsgtAliases(env.DB) : [],
    options: isAdmin ? await recordOptions(env.DB, data.selected?.seasonId ?? null) : null,
  };
}

function answersFrom(form: FormData): FsgtAnswers {
  const answers: FsgtAnswers = { teams: {}, fields: {}, ticked: form.get("phase") === "ticks" ? form.getAll("tick").map(String) : null };
  for (const [k, v] of form.entries()) {
    if (k.startsWith("t|")) answers.teams[k.slice(2)] = String(v);
    if (k.startsWith("f|")) answers.fields[k.slice(2)] = String(v);
  }
  return answers;
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const id = formText(form, "id");
  const prefix = new URL(request.url).pathname.startsWith("/en") ? "/en" : "";
  const page = (t: string) => `${prefix}/admin/calendrier-foot-7?t=${t}`;
  return dispatch(form, {
    save: async () => {
      const input = {
        fsgtGroup: formText(form, "fsgtGroup"),
        label: formText(form, "label"),
        seasonId: formText(form, "seasonId"),
        isPast: form.has("isPast"),
        isPublished: form.has("isPublished"),
      };
      if (id) {
        const result = await updateFsgtTournament(env.DB, id, input);
        return result.error ? { error: result.error } : redirect(page(id));
      }
      const made = await createFsgtTournament(env.DB, input);
      return "error" in made ? { error: made.error } : redirect(page(made.id));
    },
    publish: async () => {
      const result = await setFsgtPublished(env.DB, id, form.has("isPublished"));
      return result.error ? { error: result.error } : redirect(page(id));
    },
    alias: async () => {
      const result = await updateFsgtAlias(env.DB, formText(form, "alias"), formText(form, "target"));
      return result.error ? { error: result.error } : redirect(page(id));
    },
    update: async () => {
      const outcome = await updateFromFsgt(env.DB, id, fetchFsgt, answersFrom(form));
      if ("error" in outcome) return { error: outcome.error };
      if (outcome.status === "done") return { done: true as const };
      return { id, outcome };
    },
  });
}

const GLYPHS = {
  sync: "M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4",
  pen: "M4 20h4L19 9l-4-4L4 16z",
  plus: "M12 5v14M5 12h14",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
  cross: "M6 6l12 12M18 6 6 18",
};

function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={GLYPHS[name]} />
    </svg>
  );
}

const ALIAS_PILL = { team: "pill", opponent: "pill neutral", field: "pill warn" };

export default function CalendarSeven() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [editedAlias, setEditedAlias] = useState<string | null>(null);
  const { selected, journees, ourTeams, ownTeamIds, kits, today: now } = data;
  const next = journees.find((j) => j.date >= now)?.journee;
  useEffect(() => {
    document.getElementById("next-journee")?.scrollIntoView({ block: "start" });
  }, [selected?.id]);
  const own = (teamId: string) => ownTeamIds.includes(teamId);
  const base = `${prefix}${data.isAdmin ? "/admin" : ""}/calendrier-foot-7`;
  const score = (home: number, away: number) => `${home} – ${away}`;
  const otherDay = (date: string, usual: string) => date !== usual && <span className="pill warn">{fmt.date(date)}</span>;
  return (
    <Layout>
      <PitchBanner title={t("calendar7.link")} />
      {result && "error" in result && result.error && (
        <p className="status-bar danger" role="alert">
          {errorText(result.error)}
        </p>
      )}
      {result && "done" in result && (
        <p className="status-bar ok" role="status">
          {t("calendar7.done")}
        </p>
      )}
      {data.isAdmin && selected && !selected.isPublished && (
        <p className="status-bar warn" role="note">
          {t("calendar7.draft")}
        </p>
      )}
      <Form method="get" action={base} className="tool-line calendar7-tools">
        {data.tournaments.length > 0 && (
          <select name="t" aria-label={t("calendar7.tournament")} defaultValue={selected?.id ?? ""} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {data.tournaments.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        )}
        <select name="team" aria-label={t("calendar7.team")} defaultValue={data.teamFilter} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          <option value="">{t("calendar7.all")}</option>
          {ourTeams.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <noscript>
          <button type="submit">{t("calendar7.show")}</button>
        </noscript>
        {selected?.updatedAt && (
          <span className="tool-stamp">
            <Glyph name="clock" />
            {t("calendar7.updated")} {fmt.date(selected.updatedAt.slice(0, 10))}
          </span>
        )}
      </Form>
      {data.isAdmin && (
        <div className="tool-line">
          {selected && (
            <Form method="post">
              <input type="hidden" name="intent" value="update" />
              <input type="hidden" name="id" value={selected.id} />
              <button type="submit" className="calendar7-update" aria-label={t("calendar7.update")}>
                <Glyph name="sync" />
                <span className="label">{t("calendar7.update")}</span>
              </button>
            </Form>
          )}
          {selected && (
            <IconButton label={t("calendar7.edit")} to={`${base}?t=${selected.id}&edit=${selected.id}`}>
              <Glyph name="pen" />
            </IconButton>
          )}
          <IconButton label={t("calendar7.add")} to={`${base}?edit=`}>
            <Glyph name="plus" />
          </IconButton>
          {selected && (
            <Form method="post">
              <input type="hidden" name="intent" value="publish" />
              <input type="hidden" name="id" value={selected.id} />
              <label className="switch-label">
                <input type="checkbox" role="switch" className="switch" name="isPublished" defaultChecked={selected.isPublished} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
                {t("calendar7.published")}
              </label>
            </Form>
          )}
        </div>
      )}
      {result && "outcome" in result && result.id && result.outcome && <Questions id={result.id} outcome={result.outcome} />}
      {data.editing && (
        <Form method="post" className="form-card calendar7-form">
          <h2>{t(data.edited ? "calendar7.edit" : "calendar7.add")}</h2>
          <input type="hidden" name="intent" value="save" />
          <input type="hidden" name="id" value={data.edited?.id ?? ""} />
          <label>
            {t("calendar7.group")}
            <input name="fsgtGroup" inputMode="numeric" defaultValue={data.edited?.fsgtGroup} required />
          </label>
          <label>
            {t("calendar7.label")}
            <input name="label" defaultValue={data.edited?.label} required />
          </label>
          <label>
            {t("calendar7.season")}
            <select name="seasonId" defaultValue={data.edited?.seasonId}>
              {data.seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p className="calendar7-switches">
            <label className="switch-label">
              <input type="checkbox" role="switch" className="switch" name="isPast" defaultChecked={data.edited?.isPast} />
              {t("calendar7.past")}
            </label>
            <label className="switch-label">
              <input type="checkbox" role="switch" className="switch" name="isPublished" defaultChecked={data.edited?.isPublished} />
              {t("calendar7.published")}
            </label>
          </p>
          <div className="form-actions">
            <button type="submit">{t("save")}</button>
            <Link className="button secondary" to={selected ? `${base}?t=${selected.id}` : base}>
              {t("calendar7.cancel")}
            </Link>
          </div>
        </Form>
      )}
      {!selected && (
        <div className="card empty-body">
          <span className="empty-goal" aria-hidden="true" />
          <h2>{t("calendar7.noTournament")}</h2>
        </div>
      )}
      {selected && journees.length === 0 && (
        <div className="card empty-body">
          <span className="empty-goal" aria-hidden="true" />
          <h2>{t("calendar7.empty")}</h2>
        </div>
      )}
      <Ranking ranking={data.ranking} kits={kits} ownTeamIds={ownTeamIds} prefix={prefix} />
      <div className="journees">
        {journees.map((j) => (
          <section
            key={j.journee}
            id={j.journee === next ? "next-journee" : undefined}
            className={`card journee${j.journee === next ? " next-card" : ""}${j.date < now ? " past" : ""}`}
          >
            <h2>
              {t("calendar7.journee")} {j.journee}
              <span className="journee-date">{fmt.date(j.date)}</span>
              {j.journee === next && <span className="pill">{t("calendar7.next")}</span>}
            </h2>
            {j.games.map((g) => {
              const ours = <ClubName name={g.teamName} href={`${prefix}/teams/${g.teamId}`} kit={kits[g.teamId]} own={own(g.teamId)} />;
              const theirs = <ClubName name={g.opponentName} href={`${prefix}/opponents/${g.opponentId}`} kit={kits[g.opponentId]} />;
              const [homeScore, awayScore] = g.isHome ? [g.ourScore, g.theirScore] : [g.theirScore, g.ourScore];
              const played = homeScore !== null && awayScore !== null ? score(homeScore, awayScore) : null;
              const forfeiter = g.forfeit === "us" ? g.teamName : g.forfeit === "them" ? g.opponentName : null;
              return (
                <GameRow
                  key={g.id}
                  day={otherDay(g.date, j.date)}
                  time={g.kickoff && fmt.time(g.kickoff)}
                  field={g.fieldId && <Link to={`${prefix}/fields/${g.fieldId}`}>{g.fieldName}</Link>}
                  home={g.isHome ? ours : theirs}
                  away={g.isHome ? theirs : ours}
                  pill={
                    forfeiter ? (
                      <span className="pill danger">{t("calendar7.forfeit")}</span>
                    ) : played ? (
                      <span className="pill">{played}</span>
                    ) : g.status === "cancelled" ? (
                      <span className="pill danger">{t("calendar7.cancelled")}</span>
                    ) : (
                      <span className="pill warn">{t(g.status === "postponed" ? "calendar7.postponed" : "calendar7.upcoming")}</span>
                    )
                  }
                  note={forfeiter ? [`${t("calendar7.forfeitOf")} ${forfeiter}`, played].filter(Boolean).join(", ") : g.status === "postponed" ? g.note : null}
                />
              );
            })}
            {j.otherGames.map((g) => {
              const club = (side: typeof g.home) => (
                <ClubName name={side.name} href={side.opponentId ? `${prefix}/opponents/${side.opponentId}` : null} kit={side.opponentId ? kits[side.opponentId] : undefined} />
              );
              const played = g.score && score(g.score.home, g.score.away);
              return (
                <GameRow
                  key={`${g.home.name}-${g.away.name}`}
                  other
                  day={otherDay(g.date, j.date)}
                  time={g.time && fmt.time(g.time)}
                  field={null}
                  home={club(g.home)}
                  away={club(g.away)}
                  pill={<span className="pill grey">{g.forfeit ? t("calendar7.forfeit") : (played ?? t("calendar7.upcoming"))}</span>}
                  note={g.forfeit ? [`${t("calendar7.forfeitOf")} ${g.forfeit === "home" ? g.home.name : g.away.name}`, played].filter(Boolean).join(", ") : null}
                />
              );
            })}
            {j.rests.length > 0 && (
              <p className="rest-line">
                {t("calendar7.rest")} :
                {j.rests.map((r) => (
                  <strong key={r.teamId}>{r.teamName}</strong>
                ))}
              </p>
            )}
          </section>
        ))}
      </div>
      {data.isAdmin && data.aliases.length > 0 && data.options && (
        <details className="card accordion">
          <summary>
            {t("calendar7.aliases")}
            <span className="accordion-state">{data.aliases.length}</span>
          </summary>
          <table className="alias-table">
            <thead>
              <tr>
                <th>{t("calendar7.alias.name")}</th>
                <th>{t("calendar7.alias.linked")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.aliases.map((a) =>
                editedAlias === a.alias ? (
                  <tr key={a.alias}>
                    <td>{a.name}</td>
                    <td colSpan={2}>
                      <Form method="post" className="row-form" onSubmit={() => setEditedAlias(null)}>
                        <input type="hidden" name="intent" value="alias" />
                        <input type="hidden" name="alias" value={a.alias} />
                        <input type="hidden" name="id" value={selected?.id ?? ""} />
                        <select name="target" aria-label={t("calendar7.alias.linked")} defaultValue={`${a.kind === "opponent" ? "opp" : a.kind}:${a.recordId}`}>
                          {a.kind === "field" ? (
                            data.options!.fields.map((f) => (
                              <option key={f.id} value={`field:${f.id}`}>
                                {f.name}
                              </option>
                            ))
                          ) : (
                            <>
                              {data.options!.ourTeams.map((x) => (
                                <option key={x.id} value={`team:${x.id}`}>
                                  {x.name}
                                </option>
                              ))}
                              {data.options!.opponents.map((x) => (
                                <option key={x.id} value={`opp:${x.id}`}>
                                  {x.name}
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                        <button type="submit">{t("save")}</button>
                        <IconButton label={t("cancel")} onClick={() => setEditedAlias(null)}>
                          <Glyph name="cross" />
                        </IconButton>
                      </Form>
                    </td>
                  </tr>
                ) : (
                  <tr key={a.alias}>
                    <td>{a.name}</td>
                    <td>
                      <span className={ALIAS_PILL[a.kind]}>{t(`calendar7.alias.${a.kind}`)}</span> {a.recordName}
                    </td>
                    <td className="alias-edit">
                      <IconButton label={t("calendar7.alias.edit")} onClick={() => setEditedAlias(a.alias)}>
                        <Glyph name="pen" />
                      </IconButton>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </details>
      )}
    </Layout>
  );
}

// One game on the shared Fixture row. `other` is a game between two other clubs: grey.
function GameRow({ day, time, field, home, away, pill, note, other = false }: { day: ReactNode; time: ReactNode; field: ReactNode; home: ReactNode; away: ReactNode; pill: ReactNode; note: string | null; other?: boolean }) {
  return (
    <div className={other ? "fixture-row other-game" : "fixture-row"}>
      <span className="fixture-when">
        <span>
          {day} {time && <strong>{time}</strong>}
        </span>
        {field}
      </span>
      <span className="fixture-teams">
        <span className="home">{home}</span>
        {pill}
        <span>{away}</span>
      </span>
      {note && <p className="fixture-note">{note}</p>}
    </div>
  );
}

// A name with its jersey when the colours are known. href is null for a club the app does not know.
function ClubName({ name, href, kit, own = false }: { name: string; href: string | null; kit: string[] | undefined; own?: boolean }) {
  return (
    <span className={own ? "team-name own" : "team-name"}>
      {kit && <Jersey kit={kit} size={16} />}
      {href ? <Link to={href}>{name}</Link> : name}
    </span>
  );
}

function Ranking({ ranking, kits, ownTeamIds, prefix }: { ranking: Ranking[]; kits: Record<string, string[]>; ownTeamIds: string[]; prefix: string }) {
  const t = useT();
  if (!ranking.length) return null;
  const ours = ranking.filter((r) => r.ref?.kind === "team");
  const best = ours.reduce<Ranking | null>((m, r) => (!m || r.rank < m.rank ? r : m), null);
  return (
    <details className="card accordion ranking" open>
      <summary>
        {t("calendar7.ranking")}
        {best && <span className="pill">{best.rank}</span>}
        <span className="ranking-summary">{best && `${best.name} · ${best.pts} ${t("calendar7.pts")} · ${best.played} ${t("calendar7.played")}`}</span>
      </summary>
      <table className="ranking-table">
        <thead>
          <tr>
            <th>#</th>
            <th>{t("calendar7.rankTeam")}</th>
            <th>{t("calendar7.played")}</th>
            <th className="opt">{t("calendar7.won")}</th>
            <th className="opt">{t("calendar7.drawn")}</th>
            <th className="opt">{t("calendar7.lost")}</th>
            <th className="opt">{t("calendar7.goalsFor")}</th>
            <th className="opt">{t("calendar7.goalsAgainst")}</th>
            <th>{t("calendar7.diff")}</th>
            <th>{t("calendar7.pts")}</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((r) => {
            const href = r.ref ? `${prefix}/${r.ref.kind === "team" ? "teams" : "opponents"}/${r.ref.id}` : null;
            const mine = r.ref?.kind === "team" && ownTeamIds.includes(r.ref.id);
            return (
              <tr key={`${r.rank}-${r.name}`} className={r.ref?.kind === "team" ? "own-team" : undefined}>
                <td>{r.rank}</td>
                <td>
                  <ClubName name={r.name} href={href} kit={r.ref ? kits[r.ref.id] : undefined} own={mine} />
                </td>
                <td>{r.played}</td>
                <td className="opt">{r.won}</td>
                <td className="opt">{r.drawn}</td>
                <td className="opt">{r.lost}</td>
                <td className="opt">{r.goalsFor}</td>
                <td className="opt">{r.goalsAgainst}</td>
                <td>{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
                <td>
                  <strong>{r.pts}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

// The questions of an update: the unknown names to link, or (past season) which names are our Teams.
function Questions({ id, outcome }: { id: string; outcome: Extract<FsgtOutcome, { status: "ticks" | "ask" }> }) {
  const t = useT();
  return (
    <Form method="post">
      <input type="hidden" name="intent" value="update" />
      <input type="hidden" name="id" value={id} />
      <h2 className="status-bar warn">{t(outcome.status === "ticks" ? "calendar7.ours" : "calendar7.unclear")}</h2>
      <div className="to-handle">
        {outcome.status === "ticks" ? (
          <>
            <input type="hidden" name="phase" value="ticks" />
            {outcome.names.map((n) => (
              <label key={n.key}>
                <input type="checkbox" name="tick" value={n.key} />
                {n.name}
              </label>
            ))}
          </>
        ) : (
          <>
            {outcome.teams.map((n) => (
              <label key={n.key}>
                <span className="to-handle-payer">{n.name}</span>
                <select name={`t|${n.key}`} defaultValue={outcome.defaultTeam}>
                  <option value="skip">{t("calendar7.skip")}</option>
                  <option value="new">{t("calendar7.newOpponent")}</option>
                  {outcome.ourTeams.map((x) => (
                    <option key={x.id} value={`team:${x.id}`}>
                      {x.name}
                    </option>
                  ))}
                  {outcome.opponents.map((x) => (
                    <option key={x.id} value={`opp:${x.id}`}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {outcome.fields.map((n) => (
              <label key={n.key}>
                <span className="to-handle-payer">{n.name}</span>
                <select name={`f|${n.key}`} defaultValue="new">
                  <option value="new">{t("calendar7.newField")}</option>
                  {outcome.fieldList.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </>
        )}
        <div className="form-actions">
          <button type="submit">{t("calendar7.import")}</button>
          <Link className="button secondary" to="">
            {t("calendar7.cancel")}
          </Link>
        </div>
      </div>
    </Form>
  );
}
