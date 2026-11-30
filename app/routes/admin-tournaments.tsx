import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../form";
import { formLinkFromSlug } from "../tournaments";
import { requireAdmin } from "../session.server";
import { currentSeasonId, getTournamentFieldId, listTournaments, listUsedFieldNames, setTournamentField, updateTournament } from "../tournaments.server";
import type { Route } from "./+types/admin-tournaments";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const seasonId = await currentSeasonId(env.DB);
  return {
    tournaments: seasonId ? await listTournaments(env.DB, seasonId) : [],
    fields: await listUsedFieldNames(env.DB),
    tournamentFieldId: await getTournamentFieldId(env.DB),
    organization: env.HELLOASSO_ORGANIZATION,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  if (formText(form, "intent") === "setField") return setTournamentField(env.DB, formText(form, "fieldId"));
  return updateTournament(env.DB, formText(form, "tournamentId"), {
    date: formText(form, "date"),
    status: formText(form, "status"),
    startTime: formText(form, "startTime"),
    registrationFormLink: formText(form, "registrationFormLink"),
    paymentFormLink: formText(form, "paymentFormLink"),
  });
}

export default function AdminTournaments() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { tournaments, fields, tournamentFieldId, organization } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("admin.tournaments.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        <input type="hidden" name="intent" value="setField" />
        <label>
          {t("tournament.field")}{" "}
          <select name="fieldId" defaultValue={tournamentFieldId ?? ""}>
            <option value="" disabled />
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <button type="submit">{t("save")}</button>
      </Form>
      <ul>
        {tournaments.map((x) => (
          <li key={x.id}>
            <Form method="post">
              <input type="hidden" name="tournamentId" value={x.id} />
              <label>
                {t("tournament.date")} <input type="date" name="date" defaultValue={x.date} />
              </label>{" "}
              <label>
                {t("openEvent.time")} <input type="time" name="startTime" defaultValue={x.startTime ?? ""} />
              </label>{" "}
              <label>
                {t("tournament.status")}{" "}
                <select name="status" defaultValue={x.status}>
                  <option value="scheduled">{t("tournament.scheduled")}</option>
                  <option value="cancelled">{t("tournament.cancelled")}</option>
                </select>
              </label>{" "}
              <label>
                {t("tournament.form1")} <input name="registrationFormLink" defaultValue={formLinkFromSlug(organization, x.registrationFormSlug)} />
              </label>{" "}
              <label>
                {t("tournament.form2")} <input name="paymentFormLink" defaultValue={formLinkFromSlug(organization, x.paymentFormSlug)} />
              </label>{" "}
              <button type="submit">{t("save")}</button>{" "}
              <Link to={`${prefix}/admin/tournaments/${x.id}`}>{t("tournament.participations")}</Link>
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
