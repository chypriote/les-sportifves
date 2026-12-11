import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { Tabs } from "../components/Tabs";
import { useDates } from "../dates";
import { formText } from "../form";
import { prefixFor, useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { sessionState, type SessionState } from "../sessions";
import { ensureSessions, getDefaultInvitations, listSessions, setDefaultInvitations } from "../sessions.server";
import type { Route } from "./+types/sessions";
import { today } from "../seasons.server";
import { dispatch, useErrorText } from "../action";

export async function loader({ request }: Route.LoaderArgs) {
  const { view } = await requireRight(request, "sessions");
  const isAdmin = view === "admin";
  const url = new URL(request.url);
  await ensureSessions(env.DB);
  const now = today();
  const all = (await listSessions(env.DB, isAdmin)).map((s) => ({ ...s, state: sessionState(s, now) }));
  const upcoming = all.filter((s) => s.date >= now);
  return {
    sessions: all,
    tab: url.searchParams.get("tab") === "upcoming" ? ("upcoming" as const) : ("past" as const),
    next: upcoming[0] ?? null,
    past: all.filter((s) => s.date < now).reverse(),
    upcoming,
    isAdmin,
    editing: isAdmin && url.searchParams.get("edit") === "1",
    // Only Admins get the number.
    defaultInvitations: isAdmin ? await getDefaultInvitations(env.DB) : null,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  return dispatch(form, { setDefault: () => setDefaultInvitations(env.DB, Number(formText(form, "count"))) });
}

function StatePill({ state }: { state: SessionState }) {
  const t = useT();
  const cls = state === "upcoming" ? "pill warn" : state === "cancelled" ? "pill danger" : "pill";
  return <span className={cls}>{t(`sessions.state.${state}`)}</span>;
}

function Count({ value }: { value: number }) {
  const t = useT();
  return (
    <span className="count" title={t("sessions.invitedCount")}>
      <svg className="icon" viewBox="0 0 96 96" aria-hidden="true" focusable="false" fill="currentColor">
        <circle cx="34" cy="30" r="14" />
        <circle cx="66" cy="34" r="11" />
        <path d="M8 80c0-20 11-32 26-32s26 12 26 32zM56 80c0-12 5-22 12-26 12 0 22 10 22 26z" />
      </svg>
      <span className="visually-hidden">{t("sessions.invitedCount")}</span>
      {value}
    </span>
  );
}

export default function Sessions() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const { tab, next, past, upcoming, isAdmin, editing, defaultInvitations } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const rows = tab === "past" ? past : upcoming;
  const href = (id: string) => `${prefix}/admin/lundi/${id}`;
  return (
    <Layout>
      <PitchBanner title={t("sessions.title")} />
      {isAdmin && (
        <div className="status-bar">
          {editing ? (
            <Form method="post" action={`${prefix}/admin/lundi`}>
              <input type="hidden" name="intent" value="setDefault" />
              <label>
                {t("sessions.default")} <input type="number" name="count" min={1} defaultValue={defaultInvitations ?? undefined} />
              </label>{" "}
              <button type="submit">{t("sessions.saveDefault")}</button>
            </Form>
          ) : (
            <>
              <span>
                {t("sessions.default")}: <strong>{defaultInvitations}</strong>
              </span>
              <Link to={`${prefix}/admin/lundi?edit=1`}>{t("sessions.edit")}</Link>
            </>
          )}
        </div>
      )}
      {result?.error && <p role="alert">{errorText(result.error)}</p>}
      {next && (
        <section>
          <h2>{t("sessions.next")}</h2>
          <Link className="session-card" to={href(next.id)}>
            <span className="session-date">{fmt.date(next.date)}</span>
            <StatePill state={next.state} />
            <Count value={next.invited} />
          </Link>
        </section>
      )}
      <Tabs
        label={t("sessions.title")}
        tabs={(["past", "upcoming"] as const).map((name) => ({
          to: `${prefix}/admin/lundi?tab=${name}`,
          label: t(`sessions.tab.${name}`),
          active: name === tab,
        }))}
      />
      {rows.length === 0 && <p>{t("sessions.none")}</p>}
      <ul className="session-list">
        {rows.map((s) => (
          <li key={s.id} className={s.state === "cancelled" ? "cancelled" : undefined}>
            <Link to={href(s.id)}>
              <span className="session-date">{fmt.date(s.date)}</span>
              <span className="session-side">
                <StatePill state={s.state} />
                <Count value={s.invited} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
