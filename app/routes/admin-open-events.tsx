import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { listOpenEvents, saveOpenEvent, type OpenEventView } from "../open-events.server";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-open-events";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { events: await listOpenEvents(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  return saveOpenEvent(env.DB, formText(form, "id") || null, {
    name: formText(form, "name"),
    date: formText(form, "date"),
    startTime: formText(form, "startTime"),
    address: formText(form, "address"),
    description: formText(form, "description"),
    links: form.getAll("linkLabel").map((label, i) => ({
      label: String(label),
      url: String(form.getAll("linkUrl")[i] ?? ""),
    })),
  });
}

export default function AdminOpenEvents() {
  const t = useT();
  const { events } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const rows: (OpenEventView | null)[] = [...events, null];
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
                {t("openEvent.address")} <input name="address" defaultValue={x?.address ?? ""} required />
              </label>{" "}
              <label>
                {t("openEvent.description")} <textarea name="description" defaultValue={x?.description ?? ""} />
              </label>
              {[...(x?.links ?? []), { label: "", url: "" }].map((l, i) => (
                <div key={i}>
                  <label>
                    {t("openEvent.linkLabel")} <input name="linkLabel" defaultValue={l.label} />
                  </label>{" "}
                  <label>
                    {t("openEvent.linkUrl")} <input type="url" name="linkUrl" defaultValue={l.url} />
                  </label>
                </div>
              ))}
              <button type="submit">{x ? t("save") : t("openEvent.create")}</button>
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
