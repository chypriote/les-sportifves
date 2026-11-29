import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { listCertificates } from "../documents.server";
import { getOwnRecord } from "../adherents.server";
import { listOwnChangeRequests, sendChangeRequest } from "../change-requests.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { listOwnLicences } from "../licences.server";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { formText } from "../form";
import { requireAdherent, today } from "../session.server";
import type { Route } from "./+types/my-record";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireAdherent(request);
  const record = await getOwnRecord(env.DB, personId, today());
  if (!record) throw new Response("Not found", { status: 404 });
  return {
    ...record,
    changeRequests: await listOwnChangeRequests(env.DB, personId),
    certificates: await listCertificates(env.DB, personId),
    licences: await listOwnLicences(env.DB, personId),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const { personId } = await requireAdherent(request);
  return sendChangeRequest(env.DB, personId, formText(await request.formData(), "body"));
}

export default function MyRecord() {
  const t = useT();
  const fmt = useDates();
  const { person, teamPreference, changeRequests, certificates, licences } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const rows: [string, string | null][] = [
    [t("person.firstName"), person.firstName],
    [t("person.surname"), person.surname],
    [t("person.email"), person.email],
    [t("person.phone"), person.phone],
    [t("person.gender"), person.gender && t(`gender.${person.gender}`)],
    [t("person.birthDate"), person.birthDate && fmt.date(person.birthDate)],
    [t("person.payerEmails"), person.payerEmails.join(", ") || null],
    [t("membership.teamPreference"), teamPreference],
  ];
  return (
    <Layout>
      <Heading>{t("record.title")}</Heading>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? "-"}</dd>
          </div>
        ))}
      </dl>
      <h2>{t("docs.photo")}</h2>
      {person.photoKey ? <img src={`/person-files/photo/${person.id}`} alt="" width={120} /> : <p>{t("docs.noPhoto")}</p>}
      <h2>{t("docs.certificates")}</h2>
      {certificates.length === 0 && <p>{t("docs.none")}</p>}
      <ul>
        {certificates.map((c) => (
          <li key={c.id}>
            <a href={`/person-files/certificate/${c.id}`}>{c.seasonName}</a> - {t("docs.validUntil")} {fmt.date(c.validUntil)}
          </li>
        ))}
      </ul>
      {licences.length > 0 && <h2>{t("licences.mine")}</h2>}
      {licences.map((l) => (
        <dl key={l.number}>
          {(
            [
              [t("licences.number"), l.number],
              [t("person.firstName"), l.firstName],
              [t("person.surname"), l.surname],
              [t("licences.state"), l.state],
              [t("licences.validFrom"), l.validFrom],
              [t("licences.validUntil"), l.validUntil],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ))}
      <h2>{t("changeRequests.title")}</h2>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        <label>
          {t("changeRequests.body")} <textarea name="body" required />
        </label>{" "}
        <button type="submit">{t("changeRequests.send")}</button>
      </Form>
      <ul>
        {changeRequests.map((r) => (
          <li key={r.id}>
            {fmt.date(r.createdAt)} · {t(`changeRequests.state.${r.state}`)}
            <p>{r.body}</p>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
