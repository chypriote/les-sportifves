import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import { currentSeasonId, listFieldNames, listTournaments, updateTournament } from "../tournaments.server";
import type { Route } from "./+types/admin-tournaments";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const seasonId = await currentSeasonId(env.DB);
  return { tournaments: seasonId ? await listTournaments(env.DB, seasonId) : [], fields: await listFieldNames(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  return updateTournament(env.DB, formText(form, "tournamentId"), {
    date: formText(form, "date"),
    fieldId: formText(form, "fieldId") || null,
    status: formText(form, "status"),
    startTime: formText(form, "startTime"),
    registrationFormSlug: formText(form, "registrationFormSlug"),
    paymentFormSlug: formText(form, "paymentFormSlug"),
  });
}

export default function AdminTournaments() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { tournaments, fields } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("admin.tournaments.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <ul>
        {tournaments.map((x) => (
          <li key={x.id}>
            <Form method="post">
              <input type="hidden" name="tournamentId" value={x.id} />
              <label>
                {t("tournament.date")} <input type="date" name="date" defaultValue={x.date} />
              </label>{" "}
              <label>
                {t("tournament.field")}{" "}
                <select name="fieldId" defaultValue={x.fieldId ?? ""}>
                  <option value="" />
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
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
                {t("tournament.form1")} <input name="registrationFormSlug" defaultValue={x.registrationFormSlug ?? ""} />
              </label>{" "}
              <label>
                {t("tournament.form2")} <input name="paymentFormSlug" defaultValue={x.paymentFormSlug ?? ""} />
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
