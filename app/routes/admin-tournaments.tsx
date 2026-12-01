import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useSubmit } from "react-router";
import { Layout } from "../components/Layout";
import { PeopleCount } from "../components/PeopleCount";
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
    today: today(),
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

const stroke = { viewBox: "0 0 24 24", width: 15, height: 15, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

function LinkIcon({ set, label }: { set: boolean; label: string }) {
  return (
    <span className={`link-icon ${set ? "set" : "missing"}`} role="img" aria-label={label} data-tip={label}>
      <svg {...stroke}>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />
      </svg>
    </span>
  );
}

function WaitCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="people-count" role="img" aria-label={`${label} : ${count}`} data-tip={label}>
      <svg {...stroke} width={14} height={14}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {count}
    </span>
  );
}

export default function AdminTournaments() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const submit = useSubmit();
  const { seasons, seasonId, tournaments, today: todayDate, nextId, editId, organization } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [showLater, setShowLater] = useState(false);
  const next = tournaments.find((x) => x.id === nextId);
  const shown = tournaments.filter((x) => showLater || !next || x.date <= next.date);
  const seasonQuery = seasonId ? `season=${encodeURIComponent(seasonId)}` : "";
  const page = `${prefix}/admin/tournaments`;
  return (
    <Layout>
      <PitchBanner title={t("admin.tournaments.title")} />
      <div className="tool-line">
        <Form method="get">
          <select name="season" value={seasonId ?? ""} aria-label={t("tournament.season")} onChange={(e) => submit(e.currentTarget.form)}>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <noscript>
            <button type="submit">{t("tournament.show")}</button>
          </noscript>
        </Form>
        <label className="switch-label hide-later">
          <input type="checkbox" role="switch" className="switch" checked={showLater} onChange={(e) => setShowLater(e.target.checked)} />
          {t("tournament.showLater")}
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
            const cancelled = x.status === "cancelled";
            const past = !isNext && x.date < todayDate;
            const editing = x.id === editId;
            return [
              <tr key={x.id} className={isNext ? "next" : cancelled ? "cancelled" : past ? "past" : undefined}>
                <td data-label={t("tournament.date")}>
                  <Link to={`${page}/${x.id}`}>{fmt.date(x.date)}</Link>
                  {isNext && <span className="pill">{t("tournament.next")}</span>}
                  {cancelled && <span className="pill neutral">{t("tournament.cancelled")}</span>}
                </td>
                <td data-label={t("tournament.time")}>{x.startTime ? fmt.time(x.startTime) : ""}</td>
                <td data-label={t("tournament.forms")}>
                  {!cancelled && (
                    <span className="icon-row">
                      <LinkIcon set={!!x.registrationFormSlug} label={t(x.registrationFormSlug ? "tournament.form1Linked" : "tournament.form1Missing")} />
                      <LinkIcon set={!!x.paymentFormSlug} label={t(x.paymentFormSlug ? "tournament.form2Linked" : "tournament.form2Missing")} />
                    </span>
                  )}
                </td>
                <td data-label={t("tournament.participations")}>
                  {!cancelled && (
                    <span className="icon-row">
                      <PeopleCount count={x.participantCount} label={t("tournament.countParticipants")} />
                      {x.waitingCount > 0 && <WaitCount count={x.waitingCount} label={t("tournament.countWaiting")} />}
                    </span>
                  )}
                </td>
                <td className="row-end">
                  <Link className="icon-button" to={`${page}/${x.id}`} aria-label={t("tournament.view")} data-tip={t("tournament.view")}>
                    <svg {...stroke} width={16} height={16}>
                      <path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </Link>{" "}
                  <Link
                    className="icon-button"
                    to={`${page}?${seasonQuery}${seasonQuery ? "&" : ""}edit=${x.id}`}
                    aria-label={t("tournament.edit")}
                    data-tip={t("tournament.edit")}
                  >
                    <svg {...stroke} width={16} height={16}>
                      <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
                    </svg>
                  </Link>
                </td>
              </tr>,
              editing && (
                <tr key={`${x.id}-edit`} className="edit-row">
                  <td colSpan={5}>
                    <Form method="post" className="card edit-card">
                      <input type="hidden" name="tournamentId" value={x.id} />
                      {result?.error && <p className="banner-error" role="alert">{errorText(result.error)}</p>}
                      <div className="edit-pair">
                        <label>
                          {t("tournament.date")} <input type="date" name="date" defaultValue={x.date} required />
                        </label>
                        <label>
                          {t("tournament.time")} <input type="time" name="startTime" defaultValue={x.startTime ?? ""} />
                        </label>
                      </div>
                      <label>
                        {t("tournament.form1")}
                        <input name="registrationFormLink" placeholder={t("tournament.pasteLink")} defaultValue={formLinkFromSlug(organization, x.registrationFormSlug)} />
                      </label>
                      <label>
                        {t("tournament.form2")}
                        <input name="paymentFormLink" placeholder={t("tournament.pasteLink")} defaultValue={formLinkFromSlug(organization, x.paymentFormSlug)} />
                      </label>
                      <div className="form-actions">
                        <button type="submit" name="status" value="scheduled">
                          {t("save")}
                        </button>
                        <Link className="button secondary" to={`${page}${seasonQuery ? `?${seasonQuery}` : ""}`}>
                          {t("cancel")}
                        </Link>
                        {!cancelled && (
                          <button type="submit" name="status" value="cancelled" className="danger">
                            <svg {...stroke} width={14} height={14}>
                              <circle cx="12" cy="12" r="9" />
                              <path d="M5.600 18.400 18.400 5.600" />
                            </svg>{" "}
                            {t("tournament.cancel")}
                          </button>
                        )}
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
