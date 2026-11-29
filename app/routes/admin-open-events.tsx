import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { listOpenEvents, saveOpenEvent } from "../open-events.server";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import { listFieldNames } from "../tournaments.server";
import type { Route } from "./+types/admin-open-events";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { events: await listOpenEvents(env.DB), fields: await listFieldNames(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  return saveOpenEvent(env.DB, formText(form, "id") || null, {
    name: formText(form, "name"),
    date: formText(form, "date"),
    startTime: formText(form, "startTime"),
    fieldId: formText(form, "fieldId"),
    registrationUrl: formText(form, "registrationUrl"),
  });
}

type Row = { id: string; name: string; date: string; startTime: string; fieldId: string; registrationUrl: string | null };

export default function AdminOpenEvents() {
  const t = useT();
  const { events, fields } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const rows: (Row | null)[] = [...events, null];
  return (
    <Layout>
      <Heading>{t("admin.openEvents.title")}</Heading>
      {result && "error" in result && <p role="alert">{t(`error.openEvent.${result.error}`)}</p>}
      <ul>
        {rows.map((x) => (
          <li key={x?.id ?? "new"}>
            <Form method="post">
              <input type="hidden" name="id" value={x?.id ?? ""} />
              <label>
                {t("openEvent.name")} <input name="name" defaultValue={x?.name ?? ""} required />
              </label>{" "}
              <label>
                {t("tournament.date")} <input type="date" name="date" defaultValue={x?.date ?? ""} required />
              </label>{" "}
              <label>
                {t("openEvent.time")} <input type="time" name="startTime" defaultValue={x?.startTime ?? ""} required />
              </label>{" "}
              <label>
                {t("tournament.field")}{" "}
                <select name="fieldId" defaultValue={x?.fieldId ?? ""} required>
                  <option value="" />
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>{" "}
              <label>
                {t("openEvent.url")} <input type="url" name="registrationUrl" defaultValue={x?.registrationUrl ?? ""} />
              </label>{" "}
              <button type="submit">{x ? t("save") : t("openEvent.create")}</button>
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
