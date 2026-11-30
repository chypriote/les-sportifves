import { env } from "cloudflare:workers";
import { useState, type DragEvent } from "react";
import { Form, Link, useFetcher, useLoaderData } from "react-router";
import { FORMATS, type Format } from "../db/schema";
import { Layout } from "../components/Layout";
import { kitBar } from "../components/Jersey";
import { PitchBanner } from "../components/PitchBanner";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { draftPool, getDraftSeason, seasonTeams } from "../seasons.server";
import { sideOf } from "../sessions";
import { requireRight } from "../session.server";
import { assignPlayer, toggleCaptain } from "../teams.server";
import type { Route } from "./+types/admin-season-draft";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const draft = await getDraftSeason(env.DB);
  return {
    draft,
    pool: draft ? await draftPool(env.DB, draft.id) : [],
    teams: draft ? await seasonTeams(env.DB, draft.id) : [],
  };
}

// The Season is always the Draft Season: the form never names one.
export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const draft = await getDraftSeason(env.DB);
  if (!draft) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "move") {
    const format = formText(form, "format");
    if (!(FORMATS as readonly string[]).includes(format)) throw new Response("Bad request", { status: 400 });
    return assignPlayer(env.DB, { seasonId: draft.id, format: format as Format, personId: formText(form, "personId"), teamId: formText(form, "teamId") || null });
  }
  if (intent === "captain") return toggleCaptain(env.DB, formText(form, "teamId"), formText(form, "personId"));
  throw new Response("Bad request", { status: 400 });
}

type Data = ReturnType<typeof useLoaderData<typeof loader>>;
type Person = Data["pool"][number];
type DraftTeam = Data["teams"][number];

function Regularity({ value }: { value: Person["regularity"] }) {
  const t = useT();
  if (!value) return <span className="reg" title={t("regularity.none")}>–</span>;
  const tone = { always: "", often: "", half: " warn", sometimes: " warn", rarely: " neutral" }[value];
  return (
    <span className={`pill${tone} reg`} title={t(`regularity.${value}.answer`)}>
      <span className="short">{t(`regularity.${value}.short`)}</span>
      <span className="full">{t(`regularity.${value}`)}</span>
    </span>
  );
}

function PlayerLevelPill({ value }: { value: Person["playerLevel"] }) {
  const t = useT();
  if (!value) return null;
  return (
    <span className="pill neutral" title={t(`playerLevel.${value}`)}>
      {value}
    </span>
  );
}

function Gender({ gender }: { gender: Person["gender"] }) {
  const side = sideOf(gender);
  if (!side) return null;
  return side === "women" ? <span className="gender-f">♀</span> : <span className="gender-m">♂</span>;
}

const hasFormat = (p: Person, format: Format) => (format === "five" ? p.fiveASide : p.sevenASide);

const fullName = (p: Person) => `${p.firstName} ${p.surname}`;

function Grip({ person, name }: { person: Person; name: string }) {
  const t = useT();
  const onDragStart = (e: DragEvent) => e.dataTransfer.setData("text/plain", person.personId);
  return (
    <span className="grip" draggable onDragStart={onDragStart} role="img" aria-label={t("draft.grip").replace("{name}", name)}>
      ⋮⋮
    </span>
  );
}

function Step({ n, title, summary, open, children }: { n: number; title: string; summary?: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(open ?? false);
  return (
    <details className="draft-step" open={isOpen} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="pill">{n}</span> <span className="step-title">{title}</span>
        {summary && <span className="step-summary">{summary}</span>}
      </summary>
      {children}
    </details>
  );
}

// A step shows the people whose Membership has its Format. A person with a simple membership is in no step.
function FormatStep({ n, format, people, teams, open }: { n: number; format: Format; people: Person[]; teams: DraftTeam[]; open: boolean }) {
  const t = useT();
  const lang = useLang();
  const fetcher = useFetcher<{ error?: string }>();
  const mine = teams.filter((x) => x.format === format);
  const placed = new Set(mine.flatMap((x) => x.playerIds));
  const members = people.filter((p) => hasFormat(p, format));
  const pool = members.filter((p) => !placed.has(p.personId));
  const otherTeam = new Map(teams.filter((x) => x.format !== format).flatMap((x) => x.playerIds.map((id) => [id, x.name] as const)));
  const byId = new Map(people.map((p) => [p.personId, p]));
  const move = (personId: string, teamId: string | null) => fetcher.submit({ intent: "move", format, personId, teamId: teamId ?? "" }, { method: "post" });
  const dropOn = (teamId: string | null) => ({
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain");
      if (byId.has(id)) move(id, teamId);
    },
  });
  const five = format === "five";
  const moveSelect = (p: Person, current: string) => (
    <select className="move-select" aria-label={t("draft.move").replace("{name}", fullName(p))} value={current} onChange={(e) => move(p.personId, e.target.value || null)}>
      <option value="">{t("draft.pool")}</option>
      {mine.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  );
  const tally = (list: Person[]) => (
    <>
      <span className="gender-f">♀ {list.filter((p) => sideOf(p.gender) === "women").length}</span> <span className="gender-m">♂ {list.filter((p) => sideOf(p.gender) === "men").length}</span>
    </>
  );
  // A player with no Player Level does not count.
  const average = (list: Person[]) => {
    const levels = list.flatMap((p) => (p.playerLevel ? [p.playerLevel] : []));
    if (!levels.length) return null;
    const value = (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1);
    return t("draft.average").replace("{value}", lang === "fr" ? value.replace(".", ",") : value);
  };
  const summary = (
    <>
      {tally(members)} {t("draft.total").replace("{n}", String(members.length))} · {t("draft.noTeam").replace("{n}", String(pool.length))}
    </>
  );
  return (
    <Step n={n} title={t(five ? "draft.step.five" : "draft.step.seven")} summary={summary} open={open}>
      {fetcher.data?.error && <p role="alert">{t(`error.${fetcher.data.error}` as "error.captainFull")}</p>}
      <div className="draft-teams">
        {mine.map((team) => {
          const list = team.playerIds.map((id) => byId.get(id)).filter((p): p is Person => !!p);
          return (
            <div key={team.id} className="draft-team" {...dropOn(team.id)}>
              <div className="kit-bar" style={kitBar(team.kitHome)} />
              <div className="draft-team-head">
                <strong>{team.name}</strong> <span className="mute">{list.length}</span>
                <span className="team-count">
                  {tally(list)}
                  {average(list)}
                </span>
              </div>
              {list.length === 0 && <p className="drop-zone">{t("draft.emptyTeam")}</p>}
              {list.map((p) => (
                <div key={p.personId} className="draft-person">
                  <Grip person={p} name={fullName(p)} />
                  <Gender gender={p.gender} />
                  <span className="draft-name">
                    {fullName(p)}
                    {p.teamPreference && <q className="request">{p.teamPreference}</q>}
                  </span>
                  <PlayerLevelPill value={p.playerLevel} />
                  {five && <Regularity value={p.regularity} />}
                  <button
                    type="button"
                    className={team.captainIds.includes(p.personId) ? "captain-mark" : "captain-mark unset"}
                    aria-pressed={team.captainIds.includes(p.personId)}
                    title={t("draft.captain")}
                    onClick={() => fetcher.submit({ intent: "captain", teamId: team.id, personId: p.personId }, { method: "post" })}
                  >
                    C
                  </button>
                  {moveSelect(p, team.id)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="pool" {...dropOn(null)}>
        <h3>
          {t("draft.pool")} <span className="mute">{pool.length}</span>
        </h3>
        {pool.length === 0 ? (
          <p>{t("draft.poolEmpty")}</p>
        ) : (
          <table className="pool-table">
            <thead>
              <tr>
                <th />
                <th />
                <th />
                {five && <th />}
                <th>{t("draft.request")}</th>
                <th>{t("draft.lastTeam")}</th>
              </tr>
            </thead>
            <tbody>
              {pool.map((p) => (
                <tr key={p.personId}>
                  <td>
                    <Grip person={p} name={fullName(p)} />
                  </td>
                  <td>
                    <Gender gender={p.gender} /> {fullName(p)}
                    {otherTeam.has(p.personId) && (
                      <>
                        {" "}
                        <span className="pill neutral">{t("draft.otherTeam").replace("{format}", t(five ? "teams.seven" : "teams.five")).replace("{team}", otherTeam.get(p.personId)!)}</span>
                      </>
                    )}
                    <div className="phone-only">{moveSelect(p, "")}</div>
                  </td>
                  <td>
                    <PlayerLevelPill value={p.playerLevel} />
                  </td>
                  {five && (
                    <td>
                      <Regularity value={p.regularity} />
                    </td>
                  )}
                  <td>{p.teamPreference && <q className="request">{p.teamPreference}</q>}</td>
                  <td>{(five ? p.previousFive : p.previousSeven).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Step>
  );
}

export default function AdminSeasonDraft() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { draft, pool, teams } = useLoaderData<typeof loader>();
  const [confirming, setConfirming] = useState(false);
  if (!draft) {
    return (
      <Layout>
        <p>
          <Link to={`${prefix}/admin/seasons`}>{t("draft.back")}</Link>
        </p>
        <PitchBanner title={t("seasons.draft")} />
        <p>{t("seasons.noDraft")}</p>
      </Layout>
    );
  }
  const unplaced = (format: Format) => {
    const placed = new Set(teams.filter((x) => x.format === format).flatMap((x) => x.playerIds));
    return pool.some((p) => hasFormat(p, format) && !placed.has(p.personId));
  };
  const openFive = unplaced("five") || !unplaced("seven");
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/seasons`}>{t("draft.back")}</Link>
      </p>
      <PitchBanner
        title={`${t("seasons.draft")} ${draft.name}`}
        actions={
          <button type="button" onClick={() => setConfirming(true)}>
            <span className="label">{t("seasons.publish")}</span>
          </button>
        }
      />
      {confirming && (
        <Form method="post" action={`${prefix}/admin/seasons`} className="status-bar warn">
          <input type="hidden" name="intent" value="publish" />
          <span>{t("draft.confirm").replace("{name}", draft.name)}</span>
          <button type="submit">{t("seasons.publish")}</button>
          <button type="button" onClick={() => setConfirming(false)}>
            {t("draft.cancel")}
          </button>
        </Form>
      )}
      <FormatStep n={1} format="five" people={pool} teams={teams} open={openFive} />
      <FormatStep n={2} format="seven" people={pool} teams={teams} open={!openFive} />
      <Link className="draft-step step-link" to={`${prefix}/admin/championnat?season=${draft.id}`}>
        <span className="pill">3</span> <span className="step-title">{t("draft.step.championnat")}</span>
      </Link>
      <Link className="draft-step step-link" to={`${prefix}/admin/licences`}>
        <span className="pill">4</span> <span className="step-title">{t("draft.step.licences")}</span>
      </Link>
    </Layout>
  );
}
