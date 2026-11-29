import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { getOwnRecord } from "../adherents.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { requireAdherent, today } from "../session.server";
import type { Route } from "./+types/my-record";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireAdherent(request);
  const record = await getOwnRecord(env.DB, personId, today());
  if (!record) throw new Response("Not found", { status: 404 });
  return record;
}

export default function MyRecord() {
  const t = useT();
  const { person, teamPreference } = useLoaderData<typeof loader>();
  const rows: [string, string | null][] = [
    [t("person.firstName"), person.firstName],
    [t("person.surname"), person.surname],
    [t("person.email"), person.email],
    [t("person.phone"), person.phone],
    [t("person.gender"), person.gender && t(`gender.${person.gender}`)],
    [t("person.birthDate"), person.birthDate],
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
    </Layout>
  );
}
