import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { PersonFields } from "../components/PersonFields";
import { langFromPath, useLang, useT } from "../i18n";
import { createPerson, listPeople, parsePersonForm } from "../people.server";
import { requireAdmin } from "../session.server";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/admin-people";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { people: await listPeople(env.DB) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const parsed = parsePersonForm(await request.formData());
  if (parsed.error) return { error: parsed.error };
  const created = await createPerson(env.DB, parsed.value);
  if ("error" in created) return { error: created.error };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  return redirect(`${prefix}/admin/people/${created.id}`);
}

export default function AdminPeople() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { people } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>{t("admin.people.title")}</Heading>
      <p>
        <Link to={`${prefix}/admin/change-requests`}>{t("changeRequests.title")}</Link>
      </p>
      <ul>
        {people.map((p) => (
          <li key={p.id}>
            <Link to={`${prefix}/admin/people/${p.id}`}>
              {p.firstName} {p.surname}
            </Link>
            {p.email ? ` (${p.email})` : ""}
            {p.isAdmin ? ` - ${t("admin.role")}` : ""}
          </li>
        ))}
      </ul>
      <h2>{t("admin.people.add")}</h2>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        <PersonFields />
        <button type="submit">{t("admin.people.add")}</button>
      </Form>
    </Layout>
  );
}
