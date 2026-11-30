import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData } from "react-router";
import { FormBanner } from "../components/FormBanner";
import { Layout } from "../components/Layout";
import { PersonFields } from "../components/PersonFields";
import { PitchBanner } from "../components/PitchBanner";
import { formText } from "../form";
import { langFromPath, useLang, useT } from "../i18n";
import { createPerson, parsePersonForm } from "../people.server";
import { requireRight } from "../session.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-person-new";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  // The typed values come back with an error so the form keeps them.
  const values = {
    firstName: formText(form, "firstName"),
    surname: formText(form, "surname"),
    email: formText(form, "email"),
    phone: formText(form, "phone"),
    gender: formText(form, "gender"),
    birthDate: formText(form, "birthDate"),
    payerEmails: formText(form, "payerEmails").split(/[\s,;]+/).filter(Boolean),
  };
  const parsed = parsePersonForm(form);
  if (parsed.error) return { error: parsed.error, values };
  const created = await createPerson(env.DB, parsed.value);
  if ("error" in created) return { error: created.error, owner: created.owner, values };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  return redirect(`${prefix}/admin/people/${created.id}`);
}

export default function AdminPersonNew() {
  const t = useT();
  const errorText = useErrorText();
  const prefix = useLang() === "en" ? "/en" : "";
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/people`}>‹ {t("admin.people.title")}</Link>
      </p>
      <PitchBanner title={t("admin.people.new")} />
      {result?.error && (
        <FormBanner>
          {result.error === "emailTaken" && "owner" in result && result.owner
            ? `${t("error.emailTaken")} (${result.owner.name})`
            : errorText(result.error)}
        </FormBanner>
      )}
      <Form method="post" className="card">
        <PersonFields values={result?.values} />
        <div className="form-actions">
          <button type="submit">{t("admin.people.create")}</button>
        </div>
      </Form>
    </Layout>
  );
}
