import { env } from "cloudflare:workers";
import { Fragment, useState } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { listMissingCertificates, uploadCertificate } from "../documents.server";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-certificates";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return { missing: await listMissingCertificates(env.DB, "admin", today()) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const file = form.get("file");
  return uploadCertificate(env.DB, env.FILES, "admin", {
    personId: formText(form, "personId"),
    seasonId: formText(form, "seasonId"),
    validUntil: formText(form, "validUntil"),
    file: file instanceof File ? file : new File([], ""),
  });
}

type Row = Awaited<ReturnType<typeof loader>>["missing"][number];

function UploadForm({ row, onCancel }: { row: Row; onCancel: () => void }) {
  const t = useT();
  const errorText = useErrorText();
  const fetcher = useFetcher<typeof action>();
  const error = fetcher.data?.error;
  return (
    <fetcher.Form method="post" encType="multipart/form-data" className="card certificate-form">
      <input type="hidden" name="personId" value={row.id} />
      <input type="hidden" name="seasonId" value={row.seasonId} />
      {error && <p role="alert">{errorText(error)}</p>}
      <label>
        {t("docs.certificateFile")} <input type="file" name="file" accept="image/*,application/pdf" required />
      </label>
      <label>
        {t("docs.validUntil")} <input type="date" name="validUntil" required />
      </label>
      <div className="form-actions form-buttons">
        <button type="submit" disabled={fetcher.state !== "idle"}>
          {t("save")}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          {t("certs.cancel")}
        </button>
      </div>
    </fetcher.Form>
  );
}

export default function AdminCertificates() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { missing } = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const teamNames = [...new Set(missing.flatMap((p) => p.teams))].sort();
  const q = query.trim().toLowerCase();
  const rows = missing.filter(
    (p) =>
      (!team || p.teams.includes(team)) &&
      (!q || `${p.firstName} ${p.surname} ${p.email ?? ""}`.toLowerCase().includes(q)),
  );
  return (
    <Layout>
      <PitchBanner title={t("docs.missing.title")} />
      {missing.length === 0 ? (
        <EmptyList
          columns={[t("certs.colName"), t("certs.colTeam"), t("certs.colEmail"), t("certs.colState")]}
          text={t("docs.missing.empty")}
        />
      ) : (
        <>
          <div className="certificate-tools">
            <input type="search" aria-label={t("certs.search")} placeholder={t("certs.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <select aria-label={t("certs.team")} value={team} onChange={(e) => setTeam(e.target.value)}>
              <option value="">{t("certs.allTeams")}</option>
              {teamNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <p>{t("certs.count").replace("{n}", String(rows.length))}</p>
          <table className="certificates">
            <thead>
              <tr>
                <th>{t("certs.colName")}</th>
                <th>{t("certs.colTeam")}</th>
                <th>{t("certs.colEmail")}</th>
                <th>{t("certs.colState")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <Fragment key={p.id}>
                <tr>
                  <td>
                    <Link to={`${prefix}/admin/people/${p.id}`}>
                      {p.surname.toUpperCase()} {p.firstName}
                    </Link>
                  </td>
                  <td>{p.teams.join(", ")}</td>
                  <td>
                    {p.email}
                    {p.email && (
                      <button
                        type="button"
                        className="secondary icon-button"
                        aria-label={t("certs.copyEmail")}
                        title={t("certs.copyEmail")}
                        onClick={() => navigator.clipboard.writeText(p.email ?? "")}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                          <rect x="9" y="9" width="11" height="11" rx="2" />
                          <path d="M5 15V6a2 2 0 0 1 2-2h9" />
                        </svg>
                      </button>
                    )}
                  </td>
                  <td>
                    {p.expiredOn ? (
                      <span className="pill neutral">{t("certs.expired").replace("{date}", fmt.date(p.expiredOn))}</span>
                    ) : (
                      <span className="pill warn">{t("certs.none")}</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="secondary icon-button"
                      aria-label={t("certs.upload")}
                      aria-expanded={open === p.id}
                      title={t("certs.upload")}
                      onClick={() => setOpen(open === p.id ? null : p.id)}
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
                      </svg>
                    </button>
                  </td>
                </tr>
                {open === p.id && (
                  <tr className="certificate-form-row">
                    <td colSpan={5}>
                      <UploadForm row={p} onCancel={() => setOpen(null)} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Layout>
  );
}
