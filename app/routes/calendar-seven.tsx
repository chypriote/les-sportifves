import { env } from "cloudflare:workers";
import { useEffect } from "react";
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
import { requireAdmin, requireAdherent, today } from "../session.server";
import type { Route } from "./+types/calendar-seven";

export async function loader({ request }: Route.LoaderArgs) {
  const { view, personId } = await requireAdherent(request);
  const url = new URL(request.url);
  const isAdmin = view === "admin";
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
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "id");
  const prefix = new URL(request.url).pathname.startsWith("/en") ? "/en" : "";
  const page = (t: string) => `${prefix}/calendrier-foot-7?t=${t}`;
  if (intent === "save") {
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
  }
  if (intent === "publish") {
    const result = await setFsgtPublished(env.DB, id, form.has("isPublished"));
    return result.error ? { error: result.error } : redirect(page(id));
  }
  if (intent === "alias") {
    const result = await updateFsgtAlias(env.DB, formText(form, "alias"), formText(form, "target"));
    return result.error ? { error: result.error } : redirect(page(id));
  }
  if (intent === "update") {
    const outcome = await updateFromFsgt(env.DB, id, fetchFsgt, answersFrom(form));
    if ("error" in outcome) return { error: outcome.error };
    if (outcome.status === "done") return { done: true as const };
    return { id, outcome };
  }
  return { error: "fsgtTournament" as const };
}

export default function CalendarSeven() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const { selected, journees, ourTeams, ownTeamIds, kits, today: now } = data;
  const next = journees.find((j) => j.date >= now)?.journee;
  useEffect(() => {
    document.getElementById("next-journee")?.scrollIntoView({ block: "start" });
  }, [selected?.id]);
  const own = (teamId: string) => ownTeamIds.includes(teamId);
  const base = `${prefix}/calendrier-foot-7`;
  return (
    <Layout>
      <PitchBanner title={t("calendar7.link")} />
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}` as never)}</p>}
      {result && "done" in result && <p role="status">{t("calendar7.done")}</p>}
      <Form method="get" action={base}>
        <label>
          {t("calendar7.tournament")}{" "}
          <select name="t" defaultValue={selected?.id ?? ""}>
            {data.tournaments.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          {t("calendar7.team")}{" "}
          <select name="team" defaultValue={data.teamFilter}>
            <option value="">{t("calendar7.all")}</option>
            {ourTeams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <button type="submit">{t("calendar7.show")}</button>
        {selected?.updatedAt && (
          <p>
            {t("calendar7.updated")} {fmt.date(selected.updatedAt.slice(0, 10))}
          </p>
        )}
      </Form>
      {data.isAdmin && (
        <p>
          {selected && (
            <>
              <Form method="post" style={{ display: "inline" }}>
                <input type="hidden" name="intent" value="update" />
                <input type="hidden" name="id" value={selected.id} />
                <button type="submit">{t("calendar7.update")}</button>
              </Form>{" "}
              <Form method="post" style={{ display: "inline" }}>
                <input type="hidden" name="intent" value="publish" />
                <input type="hidden" name="id" value={selected.id} />
                <label>
                  <input type="checkbox" name="isPublished" defaultChecked={selected.isPublished} onChange={(e) => e.currentTarget.form?.requestSubmit()} /> {t("calendar7.published")}
                </label>
              </Form>{" "}
              <Link to={`${base}?t=${selected.id}&edit=${selected.id}`}>{t("calendar7.edit")}</Link>{" "}
            </>
          )}
          <Link to={`${base}?edit=`}>{t("calendar7.add")}</Link>
        </p>
      )}
      {data.isAdmin && selected && !selected.isPublished && <p role="note">{t("calendar7.draft")}</p>}
      {result && "outcome" in result && result.id && result.outcome && <Questions id={result.id} outcome={result.outcome} />}
      {data.editing && (
        <Form method="post">
          <input type="hidden" name="intent" value="save" />
          <input type="hidden" name="id" value={data.edited?.id ?? ""} />
          <p>
            <label>
              {t("calendar7.group")} <input name="fsgtGroup" inputMode="numeric" defaultValue={data.edited?.fsgtGroup} required />
            </label>{" "}
            <label>
              {t("calendar7.label")} <input name="label" defaultValue={data.edited?.label} required />
            </label>{" "}
            <label>
              {t("calendar7.season")}{" "}
              <select name="seasonId" defaultValue={data.edited?.seasonId}>
                {data.seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </p>
          <p>
            <label>
              <input type="checkbox" name="isPast" defaultChecked={data.edited?.isPast} /> {t("calendar7.past")}
            </label>{" "}
            <label>
              <input type="checkbox" name="isPublished" defaultChecked={data.edited?.isPublished} /> {t("calendar7.published")}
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
      {!selected && <p>{t("calendar7.noTournament")}</p>}
      {selected && journees.length === 0 && <p>{t("calendar7.empty")}</p>}
      <Ranking ranking={data.ranking} kits={kits} ownTeamIds={ownTeamIds} prefix={prefix} />
      {journees.map((j) => (
        <section key={j.journee} id={j.journee === next ? "next-journee" : undefined} className={j.journee === next ? "journee next" : "journee"}>
          <h2>
            {t("calendar7.journee")} {j.journee} - {fmt.date(j.date)} {j.journee === next && <span className="pill">{t("calendar7.next")}</span>}
          </h2>
          <ul>
            {j.games.map((g) => {
              const ours = (
                <ClubName name={g.teamName} href={`${prefix}/teams/${g.teamId}`} kit={kits[g.teamId]} underline={own(g.teamId)} />
              );
              const theirs = <ClubName name={g.opponentName} href={`${prefix}/opponents/${g.opponentId}`} kit={kits[g.opponentId]} />;
              const [homeTeam, awayTeam] = g.isHome ? [ours, theirs] : [theirs, ours];
              const [homeScore, awayScore] = g.isHome ? [g.ourScore, g.theirScore] : [g.theirScore, g.ourScore];
              const forfeiter = g.forfeit === "us" ? g.teamName : g.forfeit === "them" ? g.opponentName : null;
              return (
                <li key={g.id}>
                  {g.date !== j.date && <span className="pill warn">{fmt.date(g.date)}</span>} {g.kickoff && fmt.time(g.kickoff)}{" "}
                  {g.fieldId && <Link to={`${prefix}/fields/${g.fieldId}`}>{g.fieldName}</Link>} {homeTeam}{" "}
                  <strong>
                    {homeScore !== null ? `${homeScore} - ${awayScore}` : g.status === "scheduled" ? t("calendar7.upcoming") : t(`fixtures.status.${g.status}` as never)}
                  </strong>{" "}
                  {awayTeam}
                  {forfeiter && ` (${t("calendar7.forfeit")}, ${t("calendar7.forfeitOf")} ${forfeiter})`}
                  {g.status === "postponed" && g.note && ` ${g.note}`}
                </li>
              );
            })}
            {j.otherGames.map((g) => (
              <li key={`${g.home.name}-${g.away.name}`} className="other-game">
                {g.date !== j.date && <span className="pill warn">{fmt.date(g.date)}</span>} {g.time && fmt.time(g.time)}{" "}
                <ClubName name={g.home.name} href={g.home.opponentId ? `${prefix}/opponents/${g.home.opponentId}` : null} kit={g.home.opponentId ? kits[g.home.opponentId] : undefined} />{" "}
                <span>{g.score ? `${g.score.home} - ${g.score.away}` : "-"}</span>{" "}
                <ClubName name={g.away.name} href={g.away.opponentId ? `${prefix}/opponents/${g.away.opponentId}` : null} kit={g.away.opponentId ? kits[g.away.opponentId] : undefined} />
                {g.forfeit && ` (${t("calendar7.forfeit")}, ${t("calendar7.forfeitOf")} ${g.forfeit === "home" ? g.home.name : g.away.name})`}
              </li>
            ))}
          </ul>
          {j.rests.length > 0 && (
            <p>
              {t("calendar7.rest")} : {j.rests.map((r) => r.teamName).join(", ")}
            </p>
          )}
        </section>
      ))}
      {data.isAdmin && data.aliases.length > 0 && data.options && (
        <details>
          <summary>{t("calendar7.aliases")}</summary>
          <table>
            <tbody>
              {data.aliases.map((a) => (
                <tr key={a.alias}>
                  <td>{a.name}</td>
                  <td>{t(`calendar7.alias.${a.kind}` as never)}</td>
                  <td>
                    <Form method="post">
                      <input type="hidden" name="intent" value="alias" />
                      <input type="hidden" name="alias" value={a.alias} />
                      <input type="hidden" name="id" value={selected?.id ?? ""} />
                      <select name="target" defaultValue={`${a.kind === "opponent" ? "opp" : a.kind}:${a.recordId}`}>
                        {a.kind === "field" ? (
                          data.options!.fields.map((f) => (
                            <option key={f.id} value={`field:${f.id}`}>
                              {f.name}
                            </option>
                          ))
                        ) : (
                          <>
                            {[...data.options!.ourTeams].map((x) => (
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
                      </select>{" "}
                      <button type="submit">{t("save")}</button>
                    </Form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </Layout>
  );
}

// A name with its jersey when the colours are known. href is null for a club the app does not know.
function ClubName({ name, href, kit, underline = false }: { name: string; href: string | null; kit: string[] | undefined; underline?: boolean }) {
  const label = href ? (
    <Link to={href} style={underline ? { textDecoration: "underline" } : undefined}>
      {name}
    </Link>
  ) : (
    name
  );
  return (
    <span className="club-name">
      {kit && <Jersey kit={kit} size={16} />} {label}
    </span>
  );
}

function Ranking({ ranking, kits, ownTeamIds, prefix }: { ranking: Ranking[]; kits: Record<string, string[]>; ownTeamIds: string[]; prefix: string }) {
  const t = useT();
  if (!ranking.length) return null;
  const ours = ranking.filter((r) => r.ref?.kind === "team");
  const best = ours.reduce<Ranking | null>((m, r) => (!m || r.rank < m.rank ? r : m), null);
  return (
    <details className="ranking" open>
      <summary>
        <strong>{t("calendar7.ranking")}</strong> {best && <span className="pill">{best.rank}</span>}
        {best && (
          <span className="ranking-summary">
            {" "}
            {best.name} · {best.pts} {t("calendar7.pts")} · {best.played} {t("calendar7.played")}
          </span>
        )}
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
            <th className="opt">{t("calendar7.forfeits")}</th>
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
                  <ClubName name={r.name} href={href} kit={r.ref ? kits[r.ref.id] : undefined} underline={mine} />
                </td>
                <td>{r.played}</td>
                <td className="opt">{r.won}</td>
                <td className="opt">{r.drawn}</td>
                <td className="opt">{r.lost}</td>
                <td className="opt">{r.forfeits}</td>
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

function Questions({ id, outcome }: { id: string; outcome: Extract<FsgtOutcome, { status: "ticks" | "ask" }> }) {
  const t = useT();
  return (
    <Form method="post">
      <input type="hidden" name="intent" value="update" />
      <input type="hidden" name="id" value={id} />
      {outcome.status === "ticks" ? (
        <>
          <h2>{t("calendar7.ours")}</h2>
          <input type="hidden" name="phase" value="ticks" />
          <ul>
            {outcome.names.map((n) => (
              <li key={n.key}>
                <label>
                  <input type="checkbox" name="tick" value={n.key} /> {n.name}
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <h2>{t("calendar7.unclear")}</h2>
          <ul>
            {outcome.teams.map((n) => (
              <li key={n.key}>
                <label>
                  {n.name}{" "}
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
              </li>
            ))}
            {outcome.fields.map((n) => (
              <li key={n.key}>
                <label>
                  {n.name}{" "}
                  <select name={`f|${n.key}`} defaultValue="new">
                    <option value="new">{t("calendar7.newField")}</option>
                    {outcome.fieldList.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="form-actions">
        <button type="submit">{t("calendar7.import")}</button>
        <Link className="button secondary" to="">
          {t("calendar7.cancel")}
        </Link>
      </div>
    </Form>
  );
}
