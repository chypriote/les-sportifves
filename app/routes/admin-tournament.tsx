import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, useActionData, useFetcher, useLoaderData } from "react-router";
import { GenderMark, LevelPill, type Level } from "../components/Marks";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { Tabs } from "../components/Tabs";
import { useDates } from "../dates";
import { formText } from "../form";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { prefixFor, useLang, useT } from "../i18n";
import { mailerFor } from "../mail.server";
import { euros } from "../payments";
import { requireAdmin } from "../session.server";
import { assignToTeam, setTeamCount } from "../sunday-teams.server";
import { addParticipant, currentSeasonId, getTournamentPage, importParticipations, listTournaments, removeParticipation } from "../tournaments.server";
import { getWaitList, importWaitList, inviteFromWaitList, removeFromWaitList, replaceInvited } from "../wait-list.server";
import { rankReasons } from "../wait-list";
import type { Route } from "./+types/admin-tournament";

function formUrl(slug: string | null) {
  return env.HELLOASSO_ORGANIZATION && slug ? `https://www.helloasso.com/associations/${env.HELLOASSO_ORGANIZATION}/evenements/${slug}` : null;
}

const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const first = await getTournamentPage(env.DB, params.id);
  if (!first) throw new Response("Not found", { status: 404 });
  // A Sunday Tournament starts with 4 Sunday Teams.
  if (!first.teams.length) await setTeamCount(env.DB, params.id, 4);
  const page = (await getTournamentPage(env.DB, params.id))!;
  const waitList = await getWaitList(env.DB, params.id);
  if (!waitList) throw new Response("Not found", { status: 404 });
  const seasonId = await currentSeasonId(env.DB);
  const upcoming = seasonId ? (await listTournaments(env.DB, seasonId)).filter((x) => x.status === "scheduled" && x.date >= parisToday()) : [];
  const reasons = rankReasons(waitList.waiting);
  return {
    ...page,
    tab: new URL(request.url).searchParams.get("tab") === "teams" ? ("teams" as const) : ("participations" as const),
    isNext: upcoming[0]?.id === params.id,
    form1Linked: !!formUrl(page.tournament.registrationFormSlug),
    form2Linked: !!formUrl(page.tournament.paymentFormSlug),
    waitList: { ...waitList, waiting: waitList.waiting.map((e, i) => ({ ...e, reason: reasons[i] })) },
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "add") return addParticipant(env.DB, params.id, formText(form, "personId"));
  if (intent === "remove") return removeParticipation(env.DB, formText(form, "participationId"));
  if (intent === "invite" || intent === "replace") {
    const link = formUrl((await getTournamentPage(env.DB, params.id))?.tournament.paymentFormSlug ?? null);
    if (!link) return { error: "formSlug" as const };
    if (intent === "replace") return replaceInvited(env.DB, mailerFor(env), params.id, formText(form, "entryId"), link);
    return inviteFromWaitList(env.DB, mailerFor(env), params.id, form.getAll("entryId").map(String), link);
  }
  if (intent === "removeWaiting") return removeFromWaitList(env.DB, formText(form, "entryId"));
  if (intent === "teamCount") return setTeamCount(env.DB, params.id, Number(formText(form, "count")));
  if (intent === "assign") return assignToTeam(env.DB, formText(form, "participationId"), formText(form, "teamId") || null);
  if (intent === "import") {
    const client = helloAssoClientFromEnv(env);
    if (!client) return { error: "helloassoNotConfigured" as const };
    try {
      const paid = await importParticipations(env.DB, client, params.id);
      if ("error" in paid) return paid;
      const waiting = await importWaitList(env.DB, client, params.id);
      return "error" in waiting ? waiting : { ...paid, ...waiting };
    } catch {
      return { error: "helloassoFailed" as const };
    }
  }
  throw new Response("Bad request", { status: 400 });
}

type Data = Awaited<ReturnType<typeof loader>>;
type Participant = Data["participants"][number];

const TEAM_COLOURS = ["#D64545", "#2F6DB5", "#3BAA74", "#F2C94C", "#8A4FBF"];

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);
const ICON = {
  cross: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  card: "M3 6h18v12H3zM3 10h18",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 4-6 8-6s8 2 8 6",
};

function Participations({ data }: { data: Data }) {
  const t = useT();
  const fmt = useDates();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const rows = data.participants.filter((p) => `${p.firstName} ${p.surname}`.toLowerCase().includes(q));
  const taken = new Set(data.participants.map((p) => p.personId));
  return (
    <>
      <div className="tool-line">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("tournament.search")} placeholder={t("tournament.search")} />
        <details className="add-person">
          <summary className="button secondary">{t("tournament.addPerson")}</summary>
          <Form method="post">
            <select name="personId" aria-label={t("payment.person")}>
              {data.people
                .filter((x) => !taken.has(x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.firstName} {x.surname}
                  </option>
                ))}
            </select>{" "}
            <button type="submit" name="intent" value="add">
              {t("tournament.add")}
            </button>
          </Form>
        </details>
      </div>
      {rows.length === 0 ? (
        <p className="mute">{t("tournament.empty")}</p>
      ) : (
        <table className="participants">
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <GenderMark gender={p.gender} /> {p.firstName} {p.surname}{" "}
                  {!p.isAdherent && <span className="pill neutral">{t("tournament.guest")}</span>}
                </td>
                <td>
                  <LevelPill level={p.level as Level | null} />
                </td>
                <td>
                  {p.amountCents !== null && (
                    <span className="count" data-tip={`${t("tournament.payment")} · ${p.paidAt ? fmt.date(p.paidAt) : ""}`}>
                      {icon(ICON.card)} {euros(p.amountCents)} €
                    </span>
                  )}
                </td>
                <td>
                  <Form method="post">
                    <input type="hidden" name="participationId" value={p.id} />
                    <button type="submit" name="intent" value="remove" className="secondary icon-button danger" aria-label={t("tournament.remove")}>
                      {icon(ICON.cross)}
                    </button>
                  </Form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function WaitList({ data }: { data: Data }) {
  const t = useT();
  const fmt = useDates();
  const { waiting, invited } = data.waitList;
  const step2 = invited.length > 0;
  const [count, setCount] = useState(0);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const proposal = picked ?? [];
  const byId = new Map(waiting.map((e) => [e.id, e]));
  return (
    <section className="card wait-list">
      <h2>{t("waitList.title")}</h2>
      {waiting.length === 0 && !step2 && <p className="mute">{t("waitList.none")}</p>}
      {!step2 && waiting.length > 0 && (
        <>
          <h3>{t("waitList.step1")}</h3>
          <form
            className="tool-line"
            onSubmit={(e) => {
              e.preventDefault();
              setPicked(waiting.slice(0, count).map((x) => x.id));
              setConfirming(false);
            }}
          >
            <label>
              {t("waitList.count")} 
              <input type="number" min={0} max={waiting.length} value={count} onChange={(e) => setCount(Math.max(0, Number(e.target.value) || 0))} />
            </label>{" "}
            <button type="submit" className="secondary">
              {t("waitList.propose")}
            </button>
          </form>
          {picked && (
            <ol className="proposal">
              {proposal.map((id) => {
                const e = byId.get(id)!;
                return (
                  <li key={id}>
                    {e.firstName} {e.surname} <span className="mute">{t(`waitList.reason.${e.reason}`)} · {e.sundays} {t("waitList.sundays")} · {fmt.date(e.registeredAt)}</span>
                    <button type="button" className="secondary icon-button danger" aria-label={t("waitList.removeMan")} onClick={() => setPicked(proposal.filter((x) => x !== id))}>
                      {icon(ICON.cross)}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {picked && (
            <ul className="candidates">
              {waiting
                .filter((e) => !proposal.includes(e.id))
                .map((e) => (
                  <li key={e.id}>
                    {e.firstName} {e.surname}
                    <button type="button" className="secondary icon-button" aria-label={t("waitList.addMan")} onClick={() => setPicked([...proposal, e.id])}>
                      {icon(ICON.plus)}
                    </button>
                  </li>
                ))}
            </ul>
          )}
          {picked && proposal.length > 0 && (
            <Form method="post" className={confirming ? "confirm-step" : undefined}>
              {proposal.map((id) => (
                <input key={id} type="hidden" name="entryId" value={id} />
              ))}
              {confirming ? (
                <>
                  <button type="submit" name="intent" value="invite">
                    {t("waitList.confirmN").replace("{n}", String(proposal.length))}
                  </button>{" "}
                  <button type="button" className="secondary" onClick={() => setConfirming(false)}>
                    {t("waitList.cancel")}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirming(true)}>
                  {t("waitList.inviteN").replace("{n}", String(proposal.length))}
                </button>
              )}
            </Form>
          )}
        </>
      )}
      {step2 && (
        <>
          <h3>{t("waitList.step2")}</h3>
          <ul className="invited">
            {invited.map((e) => (
              <li key={e.id}>
                {e.firstName} {e.surname} <span className={e.paid ? "pill" : "pill warn"}>{e.paid ? t("waitList.paid") : t("waitList.invitedPill")}</span>
                {!e.paid && (
                  <Form method="post">
                    <input type="hidden" name="entryId" value={e.id} />
                    <button type="submit" name="intent" value="replace" className="secondary icon-button danger" aria-label={t("waitList.replace")}>
                      {icon(ICON.cross)}
                    </button>
                  </Form>
                )}
              </li>
            ))}
            {waiting[0] && (
              <li className="next-man">
                {waiting[0].firstName} {waiting[0].surname}
                <Form method="post">
                  <input type="hidden" name="entryId" value={waiting[0].id} />
                  <button type="submit" name="intent" value="invite" className="secondary icon-button" aria-label={t("waitList.inviteNext")}>
                    {icon(ICON.mail)}
                  </button>
                </Form>
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}

function Person({ p }: { p: Participant }) {
  const t = useT();
  return (
    <li
      className="team-person"
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
    >
      <span className="grip" aria-label={t("team.drag")} role="img">
        ⋮⋮
      </span>
      <div>
        <div>
          <GenderMark gender={p.gender} /> {p.firstName} {p.surname} <LevelPill level={p.level as Level | null} />{" "}
          {!p.isAdherent && (
            <span className="non-adherent" data-tip={t("tournament.guest")} aria-label={t("tournament.guest")}>
              {icon(ICON.user)}
            </span>
          )}
        </div>
        {p.playWith && <div className="mute play-with">{p.playWith}</div>}
      </div>
    </li>
  );
}

function Teams({ data }: { data: Data }) {
  const t = useT();
  const fetcher = useFetcher();
  const placed = (p: Participant) => {
    const sent = fetcher.formData;
    return sent && sent.get("participationId") === p.id ? String(sent.get("teamId") ?? "") || null : p.teamId;
  };
  const drop = (teamId: string | null) => (e: React.DragEvent) => {
    e.preventDefault();
    const participationId = e.dataTransfer.getData("text/plain");
    if (participationId) fetcher.submit({ intent: "assign", participationId, teamId: teamId ?? "" }, { method: "post" });
  };
  const zone = (id: string | null, title: string, colour?: string) => {
    const people = data.participants.filter((p) => placed(p) === id);
    const women = people.filter((p) => p.gender === "woman" || p.gender === "non_binary_woman").length;
    const men = people.filter((p) => p.gender === "man" || p.gender === "non_binary_man").length;
    return (
      <section key={id ?? "none"} className={`card team-card${id ? "" : " unassigned"}`} onDragOver={(e) => e.preventDefault()} onDrop={drop(id)}>
        {colour && <div className="kit-bar" style={{ background: colour }} />}
        <header>
          <h3>{title}</h3>
          <span className="tally">
            {women} <span className="gender-mark female">♀</span> {men} <span className="gender-mark male">♂</span>
          </span>
        </header>
        <ul className="drop-zone">
          {people.map((p) => (
            <Person key={p.id} p={p} />
          ))}
          {people.length === 0 && <li className="mute">{t("team.noOne")}</li>}
        </ul>
      </section>
    );
  };
  const count = data.teams.length >= 5 ? 5 : 4;
  return (
    <>
      <Form method="post" className="tool-line" aria-label={t("team.count")}>
        <input type="hidden" name="intent" value="teamCount" />
        <div className="segmented" role="group" aria-label={t("team.count")}>
          {[4, 5].map((n) => (
            <button key={n} type="submit" name="count" value={n} aria-pressed={count === n} className={count === n ? "on" : undefined}>
              {n}
            </button>
          ))}
        </div>
      </Form>
      <div className="team-cards sunday-teams">
        {zone(null, t("team.none"))}
        {data.teams.map((x, i) => zone(x.id, x.name, TEAM_COLOURS[i % TEAM_COLOURS.length]))}
      </div>
    </>
  );
}

export default function AdminTournament() {
  const t = useT();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const { tournament } = data;
  const base = `${prefix}/admin/tournaments/${tournament.id}`;
  const link = (linked: boolean, key: "form1" | "form2") => (
    <span className={`link-icon ${linked ? "set" : "missing"}`} data-tip={t(`tournament.${key}${linked ? "Linked" : "Missing"}` as never)} aria-label={t(`tournament.${key}${linked ? "Linked" : "Missing"}` as never)} role="img">
      {icon(ICON.link)}
    </span>
  );
  return (
    <Layout>
      <Link to={`${prefix}/admin/tournaments`} className="back-link">
        {t("tournament.back")}
      </Link>
      <PitchBanner
        title={fmt.date(tournament.date)}
        actions={
          <Form method="post">
            <button type="submit" name="intent" value="import" className="secondary">
              <span className="label">{t("tournament.import")}</span>
            </button>
          </Form>
        }
      />
      <p className="summary-line">
        {data.isNext && <span className="pill">{t("tournament.next")}</span>}
        {tournament.startTime && <span>{tournament.startTime}</span>}
        <span>
          {data.participants.length} {t("tournament.countParticipants")}
        </span>
        <span>
          {data.waitList.waiting.length} {t("tournament.countWaiting")}
        </span>
        {link(data.form1Linked, "form1")}
        {link(data.form2Linked, "form2")}
      </p>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("tournament.importDone")}: {result.created} / {result.guests} / {result.skipped} / {result.ambiguous}
        </p>
      )}
      {result && "waiting" in result && (
        <p role="status">
          {t("waitList.importDone")}: {result.waiting} / {result.known} / {result.women} / {result.ambiguous}
        </p>
      )}
      {result && "invited" in result && (
        <p role="status">
          {t("waitList.inviteDone")}: {result.invited} / {result.noEmail}
        </p>
      )}
      <Tabs
        label={t("tournament.tabs")}
        tabs={[
          { to: base, label: t("tournament.participations"), active: data.tab === "participations" },
          { to: `${base}?tab=teams`, label: t("tournament.tabTeams"), active: data.tab === "teams" },
        ]}
      />
      {data.tab === "participations" ? (
        <>
          <Participations data={data} />
          <WaitList data={data} />
        </>
      ) : (
        <Teams data={data} />
      )}
    </Layout>
  );
}
