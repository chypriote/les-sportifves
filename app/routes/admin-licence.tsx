import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { PitchBanner } from "../components/PitchBanner";
import { Layout } from "../components/Layout";
import { langFromPath, prefixFor, useLang, useT } from "../i18n";
import { getLicence, getLicencesPage, licenceDifferences, parseLicenceForm, saveLicence } from "../licences.server";
import { requireRight } from "../session.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-licence";
import { today } from "../seasons.server";

// The same page adds (no number in the path) and edits.
export async function loader({ request, params }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const { people } = await getLicencesPage(env.DB, today());
  if (!params.number) return { licence: null, people, differs: [] };
  const licence = await getLicence(env.DB, params.number);
  if (!licence) throw new Response("Not found", { status: 404 });
  return { licence, people, differs: await licenceDifferences(env.DB, licence) };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireRight(request, "admin");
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
  const errorText = useErrorText();
  const prefix = useLang() === "en" ? "/en" : "";
  const { licence, people, differs } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const here = `${prefix}/admin/licences`;
  return (
    <Layout>
      <p>
        <Link to={here}>{t("licences.back")}</Link>
      </p>
      <PitchBanner title={licence ? licence.number : t("licences.new")} />
      {differs.length > 0 && (
        <p className="lic-bar lic-bar-warn">
          {t("licences.differsBar")}{" "}
          {differs.map((d) => (d === "birthDate" ? t("licences.birthDate") : t(d === "firstName" ? "person.firstName" : "person.surname"))).join(", ")}
        </p>
      )}
      {result?.error && <p role="alert">{errorText(result.error)}</p>}
      <Form method="post" className="card">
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
            {name === "email" && <small>{t("licences.contactNote")}</small>}
            <label>
              {t(`licences.${name}`)} <input name={name} type={type} defaultValue={licence?.[name] ?? ""} />
            </label>
          </p>
        ))}
        <p className="form-actions lic-buttons">
          <button type="submit">{licence ? t("save") : t("licences.create")}</button>
          <Link className="button secondary" to={here}>
            {t("licences.cancel")}
          </Link>
        </p>
      </Form>
    </Layout>
  );
}
