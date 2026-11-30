import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useSubmit } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { formText } from "../form";
import { prefixFor, useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { formLinkFromSlug, nextTournamentId } from "../tournaments";
import { listSeasonChoices, listTournamentsWithCounts, updateTournament } from "../tournaments.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-tournaments";
import { currentSeasonId, today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const url = new URL(request.url);
  const seasons = await listSeasonChoices(env.DB);
  const asked = url.searchParams.get("season");
  const seasonId = seasons.find((s) => s.id === asked)?.id ?? (await currentSeasonId(env.DB));
  const tournaments = seasonId ? await listTournamentsWithCounts(env.DB, seasonId) : [];
  return {
    seasons,
    seasonId,
    tournaments: [...tournaments].reverse(),
    nextId: nextTournamentId(tournaments, today()),
    editId: url.searchParams.get("edit"),
    organization: env.HELLOASSO_ORGANIZATION,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const result = await updateTournament(env.DB, formText(form, "tournamentId"), {
    date: formText(form, "date"),
    status: formText(form, "status"),
    startTime: formText(form, "startTime"),
    registrationFormLink: formText(form, "registrationFormLink"),
    paymentFormLink: formText(form, "paymentFormLink"),
  });
  if (result.error) return result;
  const url = new URL(request.url);
  const season = url.searchParams.get("season");
  return redirect(season ? `${url.pathname}?season=${encodeURIComponent(season)}` : url.pathname);
}

function LinkIcon({ set, label }: { set: boolean; label: string }) {
  return (
    <svg className={`form-link ${set ? "set" : "missing"}`} viewBox="0 0 24 24" width="15" height="15" role="img" aria-label={label}>
      <title>{label}</title>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function AdminTournaments() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const submit = useSubmit();
  const { seasons, seasonId, tournaments, nextId, editId, organization } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [hideLater, setHideLater] = useState(false);
  const next = tournaments.find((x) => x.id === nextId);
  const shown = tournaments.filter((x) => !(hideLater && next && x.date > next.date));
  const seasonQuery = seasonId ? `season=${encodeURIComponent(seasonId)}` : "";
  const page = `${prefix}/admin/tournaments`;
  return (
    <Layout>
      <PitchBanner title={t("admin.tournaments.title")} />
      <div className="reading-tools">
        <Form method="get">
          <label>
            {t("tournament.season")}{" "}
            <select name="season" value={seasonId ?? ""} onChange={(e) => submit(e.currentTarget.form)}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <noscript>
            <button type="submit">{t("tournament.show")}</button>
          </noscript>
        </Form>
        <label>
          <input type="checkbox" checked={hideLater} onChange={(e) => setHideLater(e.target.checked)} />
          {t("tournament.hideLater")}
        </label>
      </div>
      <table className="tournament-table">
        <thead>
          <tr>
            <th>{t("tournament.date")}</th>
            <th>{t("tournament.time")}</th>
            <th>{t("tournament.forms")}</th>
            <th>{t("tournament.participations")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((x) => {
            const isNext = x.id === nextId;
            const editing = x.id === editId;
            return [
              <tr key={x.id} className={isNext ? "next" : x.status === "cancelled" ? "cancelled" : undefined}>
                <td data-label={t("tournament.date")}>
                  <Link to={`${page}/${x.id}`}>{fmt.date(x.date)}</Link>
                  {isNext && <span className="pill">{t("tournament.next")}</span>}
                  {x.status === "cancelled" && <span className="pill warn">{t("tournament.cancelled")}</span>}
                </td>
                <td data-label={t("tournament.time")}>{x.startTime ? fmt.time(x.startTime) : ""}</td>
                <td data-label={t("tournament.forms")}>
                  <LinkIcon set={!!x.registrationFormSlug} label={t(x.registrationFormSlug ? "tournament.form1Set" : "tournament.form1Missing")} />
                  <LinkIcon set={!!x.paymentFormSlug} label={t(x.paymentFormSlug ? "tournament.form2Set" : "tournament.form2Missing")} />
                </td>
                <td data-label={t("tournament.participations")}>
                  {x.participantCount} <span className="mute">+ {x.waitingCount} {t("waitList.title")}</span>
                </td>
                <td>
                  <Link to={`${page}?${seasonQuery}${seasonQuery ? "&" : ""}edit=${x.id}`} aria-label={t("tournament.edit")} title={t("tournament.edit")}>
                    ✎
                  </Link>
                </td>
              </tr>,
              editing && (
                <tr key={`${x.id}-edit`} className="edit-row">
                  <td colSpan={5}>
                    <Form method="post" className="edit-card">
                      <input type="hidden" name="tournamentId" value={x.id} />
                      {result?.error && <p role="alert">{errorText(result.error)}</p>}
                      <label>
                        {t("tournament.date")} <input type="date" name="date" defaultValue={x.date} required />
                      </label>
                      <label>
                        {t("tournament.time")} <input type="time" name="startTime" defaultValue={x.startTime ?? ""} />
                      </label>
                      <label>
                        {t("tournament.form1")}
                        <input name="registrationFormLink" defaultValue={formLinkFromSlug(organization, x.registrationFormSlug)} />
                      </label>
                      <label>
                        {t("tournament.form2")}
                        <input name="paymentFormLink" defaultValue={formLinkFromSlug(organization, x.paymentFormSlug)} />
                      </label>
                      <div className="form-actions button-row">
                        <button type="submit" name="status" value="scheduled">
                          {t("save")}
                        </button>
                        <Link className="button secondary" to={`${page}${seasonQuery ? `?${seasonQuery}` : ""}`}>
                          {t("cancel")}
                        </Link>
                        <button type="submit" name="status" value="cancelled" className="danger">
                          {t("tournament.cancel")}
                        </button>
                      </div>
                    </Form>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </Layout>
  );
}
