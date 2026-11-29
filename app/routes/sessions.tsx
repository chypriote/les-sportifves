import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdherent, requireAdmin } from "../session.server";
import { ensureSessions, getDefaultInvitations, listSessions, setDefaultInvitations } from "../sessions.server";
import type { Route } from "./+types/sessions";

export async function loader({ request }: Route.LoaderArgs) {
  const { view } = await requireAdherent(request);
  await ensureSessions(env.DB);
  return { sessions: await listSessions(env.DB, view === "admin"), isAdmin: view === "admin", defaultInvitations: await getDefaultInvitations(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  if (formText(form, "intent") !== "setDefault") throw new Response("Bad request", { status: 400 });
  return setDefaultInvitations(env.DB, Number(formText(form, "count")));
}

export default function Sessions() {
  const t = useT();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const { sessions, isAdmin, defaultInvitations } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("sessions.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {isAdmin && (
        <Form method="post">
          <input type="hidden" name="intent" value="setDefault" />
          <label>
            {t("sessions.default")} <input type="number" name="count" min={1} defaultValue={defaultInvitations} />
          </label>{" "}
          <button type="submit">{t("sessions.saveDefault")}</button>
        </Form>
      )}
      <ul>
        {sessions.map((s) => (
          <li key={s.id}>
            <Link to={`${prefix}/sessions/${s.id}`}>{fmt.date(s.date)}</Link>
            {s.isCurrent ? "" : ` - ${t("sessions.past")}`}
            {s.cancelled ? ` - ${t("sessions.cancelled")}` : ""}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
