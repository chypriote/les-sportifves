import { env } from "cloudflare:workers";
import { Fragment, useState } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import { CopyButton } from "../components/CopyButton";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import {
  listHealth,
  setCertificateNeeded,
  setQuestionnaireReceived,
  uploadCertificate,
  uploadQuestionnaire,
} from "../documents.server";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import { dispatch, type NoError, useErrorText } from "../action";
import type { Route } from "./+types/admin-certificates";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return { rows: await listHealth(env.DB, "admin", today()) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const text = (name: string) => formText(form, name);
  const file = form.get("file");
  const upload = file instanceof File ? file : new File([], "");
  return dispatch(form, {
    uploadCertificate: () => uploadCertificate(env.DB, env.FILES, "admin", { personId: text("personId"), seasonId: text("seasonId"), validUntil: text("validUntil"), file: upload }),
    uploadQuestionnaire: () => uploadQuestionnaire(env.DB, env.FILES, "admin", text("membershipId"), upload),
    setReceived: async () => {
      await setQuestionnaireReceived(env.DB, "admin", text("membershipId"), form.get("received") === "on");
      return {} as NoError;
    },
    setNeeded: async () => {
      await setCertificateNeeded(env.DB, "admin", text("membershipId"), text("needed") === "yes");
      return {} as NoError;
    },
  });
}

type Row = Awaited<ReturnType<typeof loader>>["rows"][number];

function UploadForm({ row, onCancel }: { row: Row; onCancel: () => void }) {
  const t = useT();
  const errorText = useErrorText();
  const fetcher = useFetcher<typeof action>();
  const error = fetcher.data?.error;
  return (
    <fetcher.Form method="post" encType="multipart/form-data" className="card certificate-form">
      <input type="hidden" name="intent" value="uploadCertificate" />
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

const uploadIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
  </svg>
);

function QuestionnaireCell({ row, prefix }: { row: Row; prefix: string }) {
  const t = useT();
  const toggle = useFetcher<typeof action>();
  const upload = useFetcher<typeof action>();
  const errorText = useErrorText();
  return (
    <>
      <toggle.Form method="post" className="switch-line">
        <input type="hidden" name="intent" value="setReceived" />
        <input type="hidden" name="membershipId" value={row.membershipId} />
        <label className="switch-label">
          <input type="checkbox" role="switch" className="switch" name="received" checked={row.questionnaireReceived} onChange={(e) => toggle.submit(e.currentTarget.form)} />
          {row.questionnaireReceived ? t("certs.received") : t("certs.notReceived")}
        </label>
      </toggle.Form>
      {row.hasQuestionnaireFile && <a href={`${prefix}/person-files/questionnaire/${row.membershipId}`}>{t("docs.open")}</a>}
      <upload.Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="uploadQuestionnaire" />
        <input type="hidden" name="membershipId" value={row.membershipId} />
        {upload.data?.error && <span role="alert">{errorText(upload.data.error)}</span>}
        <label className="button secondary icon-button" title={t("certs.uploadQuestionnaire")}>
          {uploadIcon}
          <span className="sr-only">{t("certs.uploadQuestionnaire")}</span>
          <input type="file" name="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => upload.submit(e.currentTarget.form)} />
        </label>
      </upload.Form>
    </>
  );
}

function CertificateCell({ row, open, onToggle, prefix }: { row: Row; open: boolean; onToggle: () => void; prefix: string }) {
  const t = useT();
  const needed = useFetcher<typeof action>();
  if (row.certificateId) {
    return <a href={`${prefix}/person-files/certificate/${row.certificateId}`}>{t("certs.received")}</a>;
  }
  return (
    <>
      <needed.Form method="post">
        <input type="hidden" name="intent" value="setNeeded" />
        <input type="hidden" name="membershipId" value={row.membershipId} />
        <select name="needed" aria-label={t("certs.colState")} value={row.certificateNeeded ? "yes" : "no"} onChange={(e) => needed.submit(e.currentTarget.form)}>
          <option value="yes">{t("certs.needed")}</option>
          <option value="no">{t("certs.notNeeded")}</option>
        </select>
      </needed.Form>
      {row.certificateNeeded && (
        <button type="button" className="secondary icon-button" aria-label={t("certs.upload")} aria-expanded={open} title={t("certs.upload")} onClick={onToggle}>
          {uploadIcon}
        </button>
      )}
    </>
  );
}

export default function AdminCertificates() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { rows: all } = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [followUp, setFollowUp] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const teamNames = [...new Set(all.flatMap((p) => p.teams))].sort();
  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (p) =>
      (!followUp || p.toFollowUp) &&
      (!team || p.teams.includes(team)) &&
      (!q || `${p.firstName} ${p.surname} ${p.email ?? ""}`.toLowerCase().includes(q)),
  );
  return (
    <Layout>
      <PitchBanner title={t("docs.missing.title")} />
      {all.length === 0 ? (
        <EmptyList
          columns={[t("certs.colName"), t("certs.colEmail"), t("certs.colTeam"), t("certs.colQuestionnaire"), t("certs.colState")]}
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
            <label className="switch-label">
              <input type="checkbox" role="switch" className="switch" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} />
              {t("certs.followUp")}
            </label>
          </div>
          <p>{t("certs.count").replace("{n}", String(rows.length))}</p>
          <table className="certificates">
            <thead>
              <tr>
                <th>{t("certs.colName")}</th>
                <th>{t("certs.colEmail")}</th>
                <th>{t("certs.colTeam")}</th>
                <th>{t("certs.colQuestionnaire")}</th>
                <th>{t("certs.colState")}</th>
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
                    <td>
                      {p.email && <CopyButton text={p.email} label={t("certs.colEmail")} />}
                      {p.email}
                    </td>
                    <td>{p.teams.join(", ")}</td>
                    <td>
                      <QuestionnaireCell row={p} prefix={prefix} />
                    </td>
                    <td>
                      <CertificateCell row={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} prefix={prefix} />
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
