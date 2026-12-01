import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, useActionData, useLoaderData } from "react-router";
import {
  addChange,
  addFixture,
  addSlot,
  cancelDay,
  changeFixtureField,
  generateFixtures,
  getAdminPlan,
  publishFixtures,
  removeChange,
  removeFixture,
  removeSlot,
  resolveSeasonId,
  savePlan,
} from "../championnat.server";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { formText } from "../form";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-championnat";
import { dispatch, useErrorText } from "../action";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const seasonId = await resolveSeasonId(env.DB, new URL(request.url).searchParams.get("season"));
  return { plan: seasonId ? await getAdminPlan(env.DB, seasonId) : null };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const seasonId = await resolveSeasonId(env.DB, formText(form, "seasonId"));
  if (!seasonId) throw new Response("Bad request", { status: 400 });
  const text = (name: string) => formText(form, name);
  return dispatch(form, {
    dates: () => savePlan(env.DB, seasonId, text("firstDate"), text("lastDate")),
    addSlot: () => addSlot(env.DB, seasonId, text("fieldId"), text("startTime")),
    removeSlot: () => removeSlot(env.DB, seasonId, text("id")),
    addChange: () => addChange(env.DB, seasonId, { date: text("date"), kind: text("kind"), slotId: text("slotId"), fieldId: text("fieldId"), startTime: text("startTime") }),
    removeChange: () => removeChange(env.DB, seasonId, text("id")),
    generate: () => generateFixtures(env.DB, seasonId),
    publish: () => publishFixtures(env.DB, seasonId),
    changeField: () => changeFixtureField(env.DB, seasonId, text("id"), text("fieldId")),
    removeFixture: () => removeFixture(env.DB, seasonId, text("id")),
    addFixture: () => addFixture(env.DB, seasonId, { date: text("date"), fieldId: text("fieldId"), startTime: text("startTime"), teamA: text("teamA"), teamB: text("teamB") }),
    cancelDay: () => cancelDay(env.DB, seasonId, text("date"), text("reason")),
  });
}

type Plan = NonNullable<Awaited<ReturnType<typeof loader>>["plan"]>;
type Glyph = "swap" | "trash" | "plus" | "cross";

const GLYPHS: Record<Glyph, string> = {
  swap: "M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  plus: "M12 5v14M5 12h14",
  cross: "M6 6l12 12M18 6 6 18",
};

// Icon button with a tooltip (CSS, from data-tip) and an accessible name. danger = red, for what removes.
function IconButton({ glyph, label, danger, ...rest }: { glyph: Glyph; label: string; danger?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`secondary icon-button tip${danger ? " danger" : ""}`} aria-label={label} data-tip={label} {...rest}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d={GLYPHS[glyph]} />
      </svg>
    </button>
  );
}

function Hidden({ plan, intent, extra = {} }: { plan: Plan; intent: string; extra?: Record<string, string> }) {
  return (
    <>
      <input type="hidden" name="seasonId" value={plan.seasonId} />
      <input type="hidden" name="intent" value={intent} />
      {Object.entries(extra).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

// One line that replaces the buttons: the sentence, the confirming button, "Annuler".
function ConfirmLine({ plan, intent, sentence, yes, danger, onClose, extra = {}, children }: { plan: Plan; intent: string; sentence: string; yes: string; danger?: boolean; onClose: () => void; extra?: Record<string, string>; children?: React.ReactNode }) {
  const t = useT();
  return (
    <Form method="post" className={`confirm-line${danger ? "" : " warn"}`} onSubmit={onClose}>
      <Hidden plan={plan} intent={intent} extra={extra} />
      <span>{sentence}</span>
      {children}
      <button type="submit" className={danger ? "danger" : undefined}>
        {yes}
      </button>
      <button type="button" className="secondary" onClick={onClose}>
        {t("admin.championnat.no")}
      </button>
    </Form>
  );
}

function FieldSelect({ plan, name = "fieldId", defaultValue }: { plan: Plan; name?: string; defaultValue?: string }) {
  return (
    <select name={name} defaultValue={defaultValue}>
      {plan.fields.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </select>
  );
}

function FixtureRow({ plan, game, published }: { plan: Plan; game: Plan["games"][number]; published: boolean }) {
  const t = useT();
  const fmt = useDates();
  const [mode, setMode] = useState<"field" | "remove" | null>(null);
  const team = (id: string) => plan.fiveTeams.find((x) => x.id === id)?.name ?? id;
  const close = () => setMode(null);
  return (
    <div className="fixture-row">
      <div className="fixture-when">
        <strong>{fmt.time(game.startTime)}</strong>
        <span>{plan.fieldNames[game.fieldId] ?? game.fieldId}</span>
      </div>
      <div className="fixture-teams">
        <span className="fixture-home">
          {team(game.teamA)} <Jersey kit={plan.kits[game.teamA] ?? null} size={16} />
        </span>
        <span className="fixture-vs">{t("admin.championnat.vs")}</span>
        <span className="fixture-away">
          <Jersey kit={plan.kits[game.teamB] ?? null} size={16} /> {team(game.teamB)}
        </span>
      </div>
      {published && mode === null && (
        <div className="fixture-tools">
          <IconButton glyph="swap" label={t("admin.championnat.changeField")} onClick={() => setMode("field")} />
          <IconButton glyph="trash" danger label={t("admin.championnat.removeSlot")} onClick={() => setMode("remove")} />
        </div>
      )}
      {published && mode === "field" && (
        <Form method="post" className="confirm-line" onSubmit={close}>
          <Hidden plan={plan} intent="changeField" extra={{ id: game.id }} />
          <FieldSelect plan={plan} defaultValue={game.fieldId} />
          <button type="submit">{t("save")}</button>
          <button type="button" className="secondary" onClick={close}>
            {t("admin.championnat.no")}
          </button>
        </Form>
      )}
      {published && mode === "remove" && (
        <ConfirmLine plan={plan} intent="removeFixture" extra={{ id: game.id }} sentence={t("admin.championnat.confirmRemove")} yes={t("admin.championnat.yesRemove")} danger onClose={close} />
      )}
    </div>
  );
}

function DayCard({ plan, date, published }: { plan: Plan; date: string; published: boolean }) {
  const t = useT();
  const fmt = useDates();
  const [mode, setMode] = useState<"add" | "cancel" | null>(null);
  const close = () => setMode(null);
  const cancelled = plan.cancelled.includes(date);
  const reason = plan.reasons[date];
  const games = plan.games.filter((g) => g.date === date);
  return (
    <div className={`card day-card${cancelled ? " is-cancelled" : ""}`}>
      <div className="day-head">
        <h3>{fmt.date(date)}</h3>
        {cancelled && <span className="pill neutral">{t("admin.championnat.cancelledPill")}</span>}
        {cancelled && reason && <span className="day-reason">{reason}</span>}
        {published && !cancelled && mode === null && (
          <div className="fixture-tools">
            <IconButton glyph="plus" label={t("admin.championnat.addFixture")} onClick={() => setMode("add")} />
            <IconButton glyph="cross" danger label={t("admin.championnat.cancelDay")} onClick={() => setMode("cancel")} />
          </div>
        )}
      </div>
      {mode === "cancel" && (
        <ConfirmLine plan={plan} intent="cancelDay" extra={{ date }} sentence={t("admin.championnat.confirmCancel")} yes={t("admin.championnat.yesCancel")} danger onClose={close}>
          <input name="reason" placeholder={t("admin.championnat.reason")} aria-label={t("admin.championnat.reason")} />
        </ConfirmLine>
      )}
      {mode === "add" && (
        <Form method="post" className="confirm-line" onSubmit={close}>
          <Hidden plan={plan} intent="addFixture" extra={{ date: date }} />
          <FieldSelect plan={plan} />
          <input name="startTime" placeholder="20:00" aria-label={t("admin.championnat.time")} required />
          {(["teamA", "teamB"] as const).map((name) => (
            <select key={name} name={name} aria-label={t(`admin.championnat.${name}`)}>
              {plan.fiveTeams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          ))}
          <button type="submit">{t("save")}</button>
          <button type="button" className="secondary" onClick={close}>
            {t("admin.championnat.no")}
          </button>
        </Form>
      )}
      {games.map((g) => (
        <FixtureRow key={g.id} plan={plan} game={g} published={published && !cancelled} />
      ))}
    </div>
  );
}

function Prepare({ plan, published }: { plan: Plan; published: boolean }) {
  const t = useT();
  const fmt = useDates();
  const fieldName = (id: string | null) => (id ? (plan.fieldNames[id] ?? id) : "");
  const slotLabel = (s: { startTime: string; fieldId: string }) => `${fmt.time(s.startTime)} ${fieldName(s.fieldId)}`;
  const summary = plan.plan ? `${fmt.date(plan.plan.firstDate)} → ${fmt.date(plan.plan.lastDate)} · ${plan.slots.length} ${t("admin.championnat.slotsShort")}` : "";
  return (
    <details className="prepare" open={!published}>
      <summary>
        <span>{t("admin.championnat.prepare")}</span>
        <span className="summary-state">{summary}</span>
      </summary>
      {published ? (
        <ul className="plain">
          {plan.slots.map((s) => (
            <li key={s.id}>{slotLabel(s)}</li>
          ))}
        </ul>
      ) : (
        <>
          <h4>{t("admin.championnat.dates")}</h4>
          <Form method="post" className="row-form">
            <Hidden plan={plan} intent="dates" />
            <label>
              {t("admin.championnat.first")} <input type="date" name="firstDate" defaultValue={plan.plan?.firstDate ?? ""} required />
            </label>
            <label>
              {t("admin.championnat.last")} <input type="date" name="lastDate" defaultValue={plan.plan?.lastDate ?? ""} required />
            </label>
            <button type="submit">{t("save")}</button>
          </Form>

          <h4>{t("admin.championnat.slots")}</h4>
          <ul className="plain">
            {plan.slots.map((s) => (
              <li key={s.id}>
                {slotLabel(s)}{" "}
                <Form method="post" className="inline">
                  <Hidden plan={plan} intent="removeSlot" extra={{ id: s.id }} />
                  <button type="submit" className="secondary">
                    {t("admin.championnat.remove")}
                  </button>
                </Form>
              </li>
            ))}
          </ul>
          <Form method="post" className="row-form">
            <Hidden plan={plan} intent="addSlot" />
            <label>
              {t("admin.championnat.field")} <FieldSelect plan={plan} />
            </label>
            <label>
              {t("admin.championnat.time")} <input name="startTime" placeholder="20:00" required />
            </label>
            <button type="submit">{t("admin.championnat.addSlot")}</button>
          </Form>

          <h4>{t("admin.championnat.changes")}</h4>
          <ul className="plain">
            {plan.changes.map((c) => {
              const slot = plan.slots.find((s) => s.id === c.slotId);
              return (
                <li key={c.id}>
                  {fmt.date(c.date)} - {t(`admin.championnat.kind.${c.kind}`)}: {slot ? slotLabel(slot) : ""}
                  {c.kind === "add" ? `${fmt.time(c.startTime ?? "")} ${fieldName(c.fieldId)}` : ""}
                  {c.kind === "change" ? ` -> ${fieldName(c.fieldId)}` : ""}{" "}
                  <Form method="post" className="inline">
                    <Hidden plan={plan} intent="removeChange" extra={{ id: c.id }} />
                    <button type="submit" className="secondary">
                      {t("admin.championnat.remove")}
                    </button>
                  </Form>
                </li>
              );
            })}
          </ul>
          <Form method="post" className="row-form">
            <Hidden plan={plan} intent="addChange" />
            <label>
              {t("admin.championnat.date")} <input type="date" name="date" required />
            </label>
            <label>
              {t("admin.championnat.kind")}{" "}
              <select name="kind">
                {(["add", "remove", "change"] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`admin.championnat.kind.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("admin.championnat.slot")}{" "}
              <select name="slotId">
                {plan.slots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {slotLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("admin.championnat.field")} <FieldSelect plan={plan} />
            </label>
            <label>
              {t("admin.championnat.time")} <input name="startTime" placeholder="20:00" />
            </label>
            <button type="submit">{t("admin.championnat.addChange")}</button>
          </Form>
        </>
      )}
    </details>
  );
}

function StatusBar({ plan, published }: { plan: Plan; published: boolean }) {
  const t = useT();
  const fmt = useDates();
  const [confirming, setConfirming] = useState(false);
  if (published) {
    return (
      <div className="status-bar ok" role="status">
        {t("admin.championnat.publishedOn")} {fmt.dateTime(plan.plan!.publishedAt!)}
      </div>
    );
  }
  return (
    <div className="status-bar warn" role="status">
      <span>{t("admin.championnat.draftBar")}</span>
      {confirming ? (
        <ConfirmLine plan={plan} intent="publish" sentence={t("admin.championnat.confirmPublish")} yes={t("admin.championnat.yesPublish")} onClose={() => setConfirming(false)} />
      ) : (
        <div className="status-actions">
          <Form method="post">
            <Hidden plan={plan} intent="generate" />
            <button type="submit" className="secondary">
              {t(plan.games.length ? "admin.championnat.regenerate" : "admin.championnat.generate")}
            </button>
          </Form>
          {plan.games.length > 0 && <button type="button" onClick={() => setConfirming(true)}>{t("admin.championnat.publish")}</button>}
        </div>
      )}
    </div>
  );
}

function Balance({ plan }: { plan: Plan }) {
  const t = useT();
  const fieldName = (id: string) => plan.fieldNames[id] ?? id;
  const mark = (kind: "byes" | "opponents" | "fields" | "slots") => (plan.warnings.includes(kind) ? <span className="warn-mark" role="img" aria-label={t(`admin.championnat.warning.${kind}`)} data-tip={t(`admin.championnat.warning.${kind}`)} /> : null);
  return (
    <details className="card accordion">
      <summary>
        <h2>{t("admin.championnat.counts")}</h2>
      </summary>
      <table className="balance">
        <thead>
          <tr>
            <th>{t("admin.championnat.team")}</th>
            <th>
              {t("admin.championnat.opponents")} {mark("opponents")}
            </th>
            <th>
              {t("admin.championnat.fields")} {mark("fields")}
            </th>
            <th>
              {t("admin.championnat.slotsCount")} {mark("slots")}
            </th>
            <th>
              {t("admin.championnat.byes")} {mark("byes")}
            </th>
          </tr>
        </thead>
        <tbody>
          {plan.counts.map((c) => (
            <tr key={c.team.id}>
              <td>
                <span className="balance-team">
                  <Jersey kit={plan.kits[c.team.id] ?? null} size={16} />
                  {c.team.name}
                </span>
              </td>
              <td>
                <CountList
                  rows={plan.fiveTeams
                    .filter((o) => o.id !== c.team.id)
                    .map((o) => [o.name, c.opponents[o.id] ?? 0])}
                />
              </td>
              <td>
                <CountList rows={Object.entries(c.fields).map(([f, n]) => [fieldName(f), n])} />
              </td>
              <td>
                <CountList rows={Object.entries(c.slots).map(([k, n]) => [`${k.split("@")[1]} ${fieldName(k.split("@")[0])}`, n])} />
              </td>
              <td>{c.byes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

// One line per name with its count, the most frequent first.
function CountList({ rows }: { rows: [string, number][] }) {
  const sorted = [...rows].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  return (
    <ul className="count-list">
      {sorted.map(([name, n]) => (
        <li key={name}>
          <span>{name}</span>
          <span className="count">{n}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AdminChampionnat() {
  const t = useT();
  const errorText = useErrorText();
  const { plan } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  if (!plan) {
    return (
      <Layout>
        <PitchBanner title={t("admin.championnat.banner")} />
      </Layout>
    );
  }
  const published = Boolean(plan.plan?.publishedAt);
  const dates = [...new Set([...plan.games.map((g) => g.date), ...plan.cancelled])].sort();
  return (
    <Layout>
      <PitchBanner title={t("admin.championnat.banner")} />
      <Form method="get" className="season-select">
        <label>
          {t("admin.championnat.season")}{" "}
          <select name="season" defaultValue={plan.seasonId} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {plan.seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <noscript>
          <button type="submit">{t("admin.championnat.show")}</button>
        </noscript>
      </Form>
      {result?.error && (
        <p className="banner" role="alert">
          {errorText(result.error)}
        </p>
      )}
      {plan.plan && <StatusBar plan={plan} published={published} />}
      <Prepare plan={plan} published={published} />
      {plan.games.length > 0 && <Balance plan={plan} />}
      {dates.map((date) => (
        <DayCard key={date} plan={plan} date={date} published={published} />
      ))}
    </Layout>
  );
}
