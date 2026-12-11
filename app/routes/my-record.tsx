import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { sendChangeRequest } from "../change-requests.server";
import { Jersey } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { getMyRecord } from "../my-record.server";
import { euros } from "../payments";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { formText } from "../form";
import { requireRight } from "../session.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/my-record";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireRight(request, "adherent");
  const record = await getMyRecord(env.DB, personId, today());
  if (!record) throw new Response("Not found", { status: 404 });
  return record;
}

export async function action({ request }: Route.ActionArgs) {
  const { personId } = await requireRight(request, "adherent");
  return sendChangeRequest(env.DB, personId, formText(await request.formData(), "body"));
}

export default function MyRecord() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const { person, teamPreference, playerLevel, regularity, teams, feeCents, documents, changeRequests } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const info: [string, string | null][] = [
    [t("person.firstName"), person.firstName],
    [t("person.surname"), person.surname],
    [t("person.email"), person.email],
    [t("person.phone"), person.phone],
    [t("person.gender"), person.gender && t(`gender.${person.gender}`)],
    [t("person.birthDate"), person.birthDate && fmt.date(person.birthDate)],
    [t("person.payerEmails"), person.payerEmails.join(", ") || null],
  ];
  const membership: [string, string | null][] = [
    [t("membership.teamPreference"), teamPreference],
    [t("membership.playerLevel"), playerLevel && t(`playerLevel.${playerLevel}`)],
    [t("membership.regularity"), regularity && t(`regularity.${regularity}.answer`)],
    [t("membership.fee"), feeCents === null ? null : `${euros(feeCents)} €`],
  ];
  const { certificate, licence } = documents;
  const lines: { label: string; value: string | null; pill: string; tone: "ok" | "warn" | "neutral" }[] = [
    {
      label: t("docs.photo"),
      value: null,
      pill: documents.photo === "present" ? t("docs.present") : t("docs.missing"),
      tone: documents.photo === "present" ? "ok" : "warn",
    },
    {
      label: t("docs.certificate"),
      value: null,
      pill: !certificate
        ? t("docs.missing")
        : certificate.status === "valid"
          ? `${t("docs.validUntil")} ${fmt.date(certificate.validUntil)}`
          : `${t("docs.expiredOn")} ${fmt.date(certificate.validUntil)}`,
      tone: !certificate ? "warn" : certificate.status === "valid" ? "ok" : "neutral",
    },
    {
      label: t("licences.mine"),
      value: licence?.number ?? null,
      pill: !licence ? t("docs.missing") : licence.status === "valid" ? t("docs.valid") : t("licences.notValid"),
      tone: !licence ? "warn" : licence.status === "valid" ? "ok" : "neutral",
    },
  ];
  const initials = `${person.firstName[0] ?? ""}${person.surname[0] ?? ""}`.toUpperCase();
  return (
    <Layout>
      <PitchBanner title={t("record.title")} />
      <div className="card me-head">
        {person.photoKey ? (
          <img className="me-photo" src={`/person-files/photo/${person.id}`} alt="" width={64} height={64} />
        ) : (
          <span className="initials" aria-hidden="true">
            {initials}
          </span>
        )}
        <div className="me-who">
          <h2>
            {person.firstName} {person.surname}
          </h2>
          <p className="me-teams">
            {teams.map((team) => (
              <span key={team.id}>
                <Jersey kit={team.kitHome} size={16} /> {team.name}
                {team.isCaptain && <span className="captain-mark" title={t("teams.captain")}>C</span>}
              </span>
            ))}
          </p>
        </div>
        <a className="button secondary" href="#change-request">
          {t("changeRequests.ask")}
        </a>
      </div>
      <div className="me-columns">
        <div className="card">
          <h2>{t("record.info")}</h2>
          <Rows rows={info} />
        </div>
        <div className="card">
          <h2>{t("record.membership")}</h2>
          <Rows rows={membership} />
        </div>
      </div>
      <div className="card">
        <h2>{t("record.documents")}</h2>
        <ul className="doc-lines">
          {lines.map((l) => (
            <li key={l.label}>
              <span>
                {l.label}
                {l.value && <strong> {l.value}</strong>}
              </span>
              <span className={`pill${l.tone === "ok" ? "" : ` ${l.tone}`}`}>{l.pill}</span>
            </li>
          ))}
        </ul>
      </div>
      {changeRequests.length > 0 && (
        <div className="card">
          <h2>{t("changeRequests.mine")}</h2>
          <ul className="doc-lines">
            {changeRequests.map((r) => (
              <li key={r.id}>
                <span>
                  {fmt.date(r.createdAt)}
                  <br />
                  {r.body}
                </span>
                <span className={`pill${r.state === "done" ? "" : " warn"}`}>{t(`changeRequests.state.${r.state}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card" id="change-request">
        <h2>{t("changeRequests.ask")}</h2>
        {result?.error && <p role="alert">{errorText(result.error)}</p>}
        <Form method="post">
          <label>
            {t("changeRequests.body")} <textarea name="body" required />
          </label>{" "}
          <button type="submit">{t("changeRequests.send")}</button>
        </Form>
      </div>
    </Layout>
  );
}

function Rows({ rows }: { rows: [string, string | null][] }) {
  return (
    <dl className="def-rows">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}
