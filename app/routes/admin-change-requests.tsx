import { env } from "cloudflare:workers";
import { Form, Link, useLoaderData } from "react-router";
import { listAllChangeRequests, markDone } from "../change-requests.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-change-requests";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { requests: await listAllChangeRequests(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  if (formText(form, "intent") !== "done") throw new Response("Bad request", { status: 400 });
  await markDone(env.DB, formText(form, "id"));
  return {};
}

export default function AdminChangeRequests() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { requests } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("changeRequests.title")}</Heading>
      <ul>
        {requests.map((r) => (
          <li key={r.id}>
            <p>
              <Link to={`${prefix}/admin/people/${r.personId}`}>
                {r.firstName} {r.surname}
              </Link>{" "}
              · {fmt.date(r.createdAt)} · {t(`changeRequests.state.${r.state}`)}
            </p>
            <p>{r.body}</p>
            {r.state === "open" && (
              <Form method="post">
                <input type="hidden" name="intent" value="done" />
                <input type="hidden" name="id" value={r.id} />
                <button type="submit">{t("changeRequests.markDone")}</button>
              </Form>
            )}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
