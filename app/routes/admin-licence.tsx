import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { langFromPath, prefixFor, useLang, useT } from "../i18n";
import { getLicence, getLicencesPage, parseLicenceForm, saveLicence } from "../licences.server";
import { requireAdmin, today } from "../session.server";
import type { Route } from "./+types/admin-licence";

// The same page adds (no number in the path) and edits.
export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const { people } = await getLicencesPage(env.DB, today());
  if (!params.number) return { licence: null, people };
  const licence = await getLicence(env.DB, params.number);
  if (!licence) throw new Response("Not found", { status: 404 });
  return { licence, people };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  if (params.number) form.set("number", params.number);
  const parsed = parseLicenceForm(form);
  if (parsed.error) return { error: parsed.error };
  const saved = await saveLicence(env.DB, parsed.value, params.number ? "edit" : "add");
  if (saved.error) return { error: saved.error };
  return redirect(`${prefixFor(langFromPath(new URL(request.url).pathname))}/admin/licences`);
}

const FIELDS = [
  ["sex", "text"],
  ["birthDate", "date"],
  ["state", "text"],
  ["issuedOn", "date"],
  ["validFrom", "date"],
  ["validUntil", "date"],
  ["email", "text"],
  ["phone", "text"],
  ["address", "text"],
  ["postalCode", "text"],
  ["city", "text"],
] as const;

export default function AdminLicence() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { licence, people } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/licences`}>{t("licences.title")}</Link>
      </p>
      <Heading>{licence ? licence.number : t("licences.add")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        {!licence && (
          <p>
            <label>
              {t("licences.number")} <input name="number" required />
            </label>
          </p>
        )}
        <p>
          <label>
            {t("licences.person")}{" "}
            <select name="personId" defaultValue={licence?.personId ?? ""} required>
              <option value=""></option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            {t("person.firstName")} <input name="firstName" defaultValue={licence?.firstName ?? ""} required />
          </label>
        </p>
        <p>
          <label>
            {t("person.surname")} <input name="surname" defaultValue={licence?.surname ?? ""} required />
          </label>
        </p>
        {FIELDS.map(([name, type]) => (
          <p key={name}>
            <label>
              {t(`licences.${name}`)} <input name={name} type={type} defaultValue={licence?.[name] ?? ""} />
            </label>
          </p>
        ))}
        <button type="submit">{t("save")}</button>
      </Form>
    </Layout>
  );
}
