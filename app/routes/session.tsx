import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../people.server";
import { requireSessionAccess, today } from "../session.server";
import { cancelSession, getSessionPage, registerAdherent, unregister } from "../sessions.server";
import type { Route } from "./+types/session";

export async function loader({ request, params }: Route.LoaderArgs) {
  const access = await requireSessionAccess(request);
  const page = await getSessionPage(env.DB, params.id, today());
  if (!page) throw new Response("Not found", { status: 404 });
  return { ...page, isAdmin: access.isAdmin };
}

export async function action({ request, params }: Route.ActionArgs) {
  const access = await requireSessionAccess(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "add") return registerAdherent(env.DB, params.id, formText(form, "personId"), today());
  if (intent === "remove") {
    await unregister(env.DB, params.id, formText(form, "personId"));
    return {};
  }
  if (intent === "cancel") {
    if (!access.isAdmin) throw new Response("Forbidden", { status: 403 });
    await cancelSession(env.DB, params.id);
    return {};
  }
  throw new Response("Bad request", { status: 400 });
}

export default function Session() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { session, registered, candidates, isAdmin } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/sessions`}>{t("sessions.back")}</Link>
      </p>
      <Heading>
        {session.date}
        {session.cancelled ? ` - ${t("sessions.cancelled")}` : ""}
      </Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {isAdmin && !session.cancelled && (
        <Form method="post">
          <input type="hidden" name="intent" value="cancel" />
          <button type="submit">{t("sessions.cancel")}</button>
        </Form>
      )}
      <h2>{t("sessions.registered")}</h2>
      {registered.length === 0 && <p>{t("sessions.empty")}</p>}
      <ol>
        {registered.map((r) => (
          <li key={r.personId}>
            {r.name} - {t("sessions.registeredAt")} <time dateTime={r.createdAt}>{r.createdAt.slice(0, 16).replace("T", " ")}</time>{" "}
            <Form method="post" style={{ display: "inline" }}>
              <input type="hidden" name="intent" value="remove" />
              <input type="hidden" name="personId" value={r.personId} />
              <button type="submit">{t("sessions.remove")}</button>
            </Form>
          </li>
        ))}
      </ol>
      {!session.cancelled && (
        <Form method="post">
          <input type="hidden" name="intent" value="add" />
          <select name="personId" aria-label={t("sessions.add")}>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>{" "}
          <button type="submit">{t("sessions.add")}</button>
        </Form>
      )}
    </Layout>
  );
}
