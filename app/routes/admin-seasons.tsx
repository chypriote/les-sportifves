import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { CopyLinkButton } from "../components/CopyLinkButton";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { prefixFor, useLang, useT } from "../i18n";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { firstLoad, importPayments, priceFormatsFromForm, setPriceFormats, syncPrices } from "../payments.server";
import { formText } from "../form";
import { requireRight } from "../session.server";
import { createDraftSeason, listSeasonOverviews, publishDraft, updateSeason } from "../seasons.server";
import { formLinkFromSlug } from "../tournaments";
import type { FirstLoadResult } from "../payments.server";
import type { Route } from "./+types/admin-seasons";
import { dispatch, useErrorText } from "../action";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const all = await listSeasonOverviews(env.DB);
  return {
    draft: all.find((s) => s.isDraft) ?? null,
    current: all.find((s) => s.isCurrent) ?? null,
    past: all.filter((s) => !s.isCurrent && !s.isDraft),
    organization: env.HELLOASSO_ORGANIZATION,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const text = (name: string) => formText(form, name);
  const seasonId = text("seasonId");
  return dispatch(form, {
    createDraft: async () => {
      const created = await createDraftSeason(env.DB, { startDate: text("startDate"), endDate: text("endDate") });
      return "error" in created ? { error: created.error } : { error: undefined };
    },
    publish: async () => {
      const published = await publishDraft(env.DB);
      return "error" in published ? { error: published.error } : { error: undefined };
    },
    updateSeason: async () => {
      const updated = await updateSeason(env.DB, seasonId, { startDate: text("startDate"), endDate: text("endDate"), formLink: text("formLink") });
      if (updated.error) return { error: updated.error, failedSeason: seasonId };
      // The Season is saved; the prices of its form are listed for the Admin to tick the Formats.
      const client = helloAssoClientFromEnv(env);
      if (client && text("formLink")) {
        try {
          await syncPrices(env.DB, client, seasonId);
        } catch {
          return { saved: seasonId, error: "helloassoFailed" as const };
        }
      }
      return { saved: seasonId };
    },
    setPriceFormats: async () => {
      await setPriceFormats(env.DB, seasonId, priceFormatsFromForm(form));
      return { error: undefined };
    },
    firstLoad: async () => {
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) return { error: "noFile" as const };
      return firstLoad(env.DB, seasonId, await file.text());
    },
    import: async () => {
      const client = helloAssoClientFromEnv(env);
      if (!client) return { error: "helloassoNotConfigured" as const };
      try {
        return await importPayments(env.DB, client, seasonId);
      } catch {
        return { error: "helloassoFailed" as const };
      }
    },
  });
}

type Overview = Route.ComponentProps["loaderData"]["past"][number];

const svg = { viewBox: "0 0 24 24", width: 15, height: 15, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

function LinkIcon({ linked, label }: { linked: boolean; label: string }) {
  return (
    <span className={linked ? "link-icon linked" : "link-icon missing"} role="img" aria-label={label} title={label}>
      <svg {...svg}>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
    </span>
  );
}

function SeasonCard({ season, organization, children }: { season: Overview; organization: string | undefined; children?: React.ReactNode }) {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const result = useActionData<typeof action>();
  // The result the page had when the form opened: a newer "saved" result for this Season closes it.
  const [openedAt, setOpenedAt] = useState<{ result: typeof result } | null>(null);
  const saved = !!result && "saved" in result && result.saved === season.id;
  const editing = openedAt !== null && !(saved && result !== openedAt.result);
  const setEditing = (open: boolean) => setOpenedAt(open ? { result } : null);
  const failed = result && "failedSeason" in result && result.failedSeason === season.id && editing ? result.error : null;
  const link = formLinkFromSlug(organization, season.formSlug);
  const status = season.isDraft ? "draft" : season.isCurrent ? "current" : "past";
  return (
    <div className={`card season-card ${status}`}>
      <div className="season-head">
        <strong>{season.name}</strong>
        {status !== "past" && <span className={status === "draft" ? "pill warn" : "pill"}>{t(status === "draft" ? "seasons.pillDraft" : "seasons.pillCurrent")}</span>}
        <span className="season-dates">
          {fmt.date(season.startDate)} – {fmt.date(season.endDate)}
        </span>
      </div>
      {season.isDraft ? (
        children
      ) : editing ? (
        <Form method="post" className="season-form">
          <input type="hidden" name="intent" value="updateSeason" />
          <input type="hidden" name="seasonId" value={season.id} />
          {failed && <p role="alert">{errorText(failed)}</p>}
          <label>
            {t("seasons.startDate")} <input type="date" name="startDate" defaultValue={season.startDate} required />
          </label>
          <label>
            {t("seasons.endDate")} <input type="date" name="endDate" defaultValue={season.endDate} required />
          </label>
          <label>
            {t("seasons.formLink")} <input name="formLink" defaultValue={link} placeholder="https://www.helloasso.com/associations/…/evenements/…" />
          </label>
          <div className="form-actions season-actions">
            <button type="submit">{t("save")}</button>
            <button type="button" className="secondary" onClick={() => setEditing(false)}>
              {t("cancel")}
            </button>
          </div>
        </Form>
      ) : (
        <>
          <div className="season-link">
            <LinkIcon linked={!!link} label={t(link ? "seasons.linked" : "seasons.notLinked")} />
            <span className="season-link-text">{link || t("seasons.notLinked")}</span>
            {link && <CopyLinkButton label={t("seasons.copyLink")} value={link} />}
            <button type="button" className="secondary icon-button" aria-label={t("seasons.edit")} title={t("seasons.edit")} onClick={() => setEditing(true)}>
              <svg {...svg} width={18} height={18}>
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
            </button>
          </div>
          {season.prices.length > 0 && (
            <Form method="post">
              <input type="hidden" name="intent" value="setPriceFormats" />
              <input type="hidden" name="seasonId" value={season.id} />
              <h3>{t("seasons.prices")}</h3>
              <ul className="payment-rows price-rows">
                {season.prices.map((p) => (
                  <li key={p.name}>
                    <input type="hidden" name="price" value={p.name} />
                    <span>{p.name}</span>
                    <label className="chip">
                      <input type="checkbox" name="five" value={p.name} defaultChecked={p.fiveASide} /> {t("teams.five")}
                    </label>
                    <label className="chip">
                      <input type="checkbox" name="seven" value={p.name} defaultChecked={p.sevenASide} /> {t("teams.seven")}
                    </label>
                  </li>
                ))}
              </ul>
              <div className="form-actions buttons">
                <button type="submit">{t("save")}</button>
              </div>
            </Form>
          )}
          <p className="season-facts">
            {t("seasons.adherents")}: {season.adherents}
          </p>
          {season.payments > 0 && (
            <p className="season-facts">
              {t("seasons.lastImport")}: {season.lastPaymentDate ? fmt.date(season.lastPaymentDate.slice(0, 10)) : "–"} · {season.payments} {t("seasons.payments")} · {season.toLink} {t("seasons.toLink")}
            </p>
          )}
          {season.isCurrent && season.formSlug && (
            <Form method="post">
              <input type="hidden" name="intent" value="import" />
              <input type="hidden" name="seasonId" value={season.id} />
              <button type="submit" className="secondary">
                {t("import.run")}
              </button>
            </Form>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminSeasons() {
  const t = useT();
  const errorText = useErrorText();
  const prefix = prefixFor(useLang());
  const { draft, current, past, organization } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const failed = result && "failed" in result ? (result.failed as FirstLoadResult["failed"]) : [];
  const all = [...(current ? [current] : []), ...past];
  return (
    <Layout>
      <PitchBanner
        title={t("seasons.title")}
        actions={
          <Link to={`${prefix}/admin/seasons/new`} className="button" aria-disabled={!!draft} aria-label={t("seasons.new")}>
            <span className="label">{t("seasons.new")}</span>
            <span className="plus" aria-hidden="true">
              +
            </span>
          </Link>
        }
      />
      {result && "error" in result && result.error && !("failedSeason" in result) && <p role="alert">{errorText(result.error)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("import.done")}: {result.created} / {result.pending} / {result.skipped}
        </p>
      )}
      {failed.length > 0 && (
        <div role="alert">
          <p>{t("firstLoad.failed")}</p>
          <ul>
            {failed.map((f) => (
              <li key={f.line}>
                {t("firstLoad.line")} {f.line}: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {draft && (
        <section>
          <h2>{t("seasons.draftBlock")}</h2>
          <SeasonCard season={draft} organization={organization}>
            <p className="season-facts">{t("seasons.draftNote")}</p>
            <Link to={`${prefix}/admin/seasons/draft`} className="button">
              {t("seasons.openDraft")}
            </Link>
          </SeasonCard>
        </section>
      )}
      {current && (
        <section>
          <h2>{t("seasons.currentBlock")}</h2>
          <SeasonCard season={current} organization={organization} />
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2>{t("seasons.past")}</h2>
          {past.map((s) => (
            <details key={s.id} className="season-past">
              <summary>
                <strong>{s.name}</strong>
                <span className="season-facts">
                  {s.adherents} {t("seasons.adherentsShort")}
                </span>
                <LinkIcon linked={!!s.formSlug} label={t(s.formSlug ? "seasons.linked" : "seasons.notLinked")} />
              </summary>
              <SeasonCard season={s} organization={organization} />
            </details>
          ))}
        </section>
      )}
      <details className="season-past">
        <summary>{t("firstLoad.title")}</summary>
        <Form method="post" encType="multipart/form-data">
          <input type="hidden" name="intent" value="firstLoad" />
          <label>
            {t("membership.season")}{" "}
            <select name="seasonId">
              {all.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            {t("firstLoad.file")} <input type="file" name="file" accept=".csv,text/csv" required />
          </label>{" "}
          <button type="submit">{t("firstLoad.run")}</button>
        </Form>
      </details>
    </Layout>
  );
}
