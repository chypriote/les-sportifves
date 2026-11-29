import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { PersonFields } from "../components/PersonFields";
import { useLang, useT } from "../i18n";
import {
  addMembership,
  formText,
  getPersonPage,
  membershipFields,
  parsePersonForm,
  setAdmin,
  updateMembership,
  updatePerson,
} from "../people.server";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-person";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const page = await getPersonPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return page;
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "save") {
    const parsed = parsePersonForm(form);
    if (parsed.error) return { error: parsed.error };
    return updatePerson(env.DB, params.id, parsed.value);
  }
  if (intent === "setAdmin") {
    await setAdmin(env.DB, params.id, form.get("isAdmin") === "on");
    return {};
  }
  if (intent === "addMembership") {
    return addMembership(env.DB, {
      personId: params.id,
      seasonId: formText(form, "seasonId"),
      teamPreference: membershipFields(form).teamPreference,
    });
  }
  if (intent === "updateMembership") {
    return updateMembership(env.DB, formText(form, "membershipId"), membershipFields(form));
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminPerson() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { person, memberships, seasons } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/people`}>{t("admin.people.title")}</Link>
      </p>
      <Heading>
        {person.firstName} {person.surname}
      </Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}

      <Form method="post">
        <input type="hidden" name="intent" value="save" />
        <PersonFields values={person} />
        <button type="submit">{t("save")}</button>
      </Form>

      <h2>{t("admin.role")}</h2>
      <Form method="post">
        <input type="hidden" name="intent" value="setAdmin" />
        <label>
          <input type="checkbox" name="isAdmin" defaultChecked={person.isAdmin} /> {t("admin.role")}
        </label>{" "}
        <button type="submit">{t("save")}</button>
      </Form>

      <h2>{t("membership.title")}</h2>
      <ul>
        {memberships.map((m) => (
          <li key={m.id}>
            <Form method="post">
              <input type="hidden" name="intent" value="updateMembership" />
              <input type="hidden" name="membershipId" value={m.id} />
              <strong>{m.seasonName}</strong>{" "}
              <label>
                {t("membership.teamPreference")} <input name="teamPreference" defaultValue={m.teamPreference ?? ""} />
              </label>{" "}
              <label>
                {t("membership.endDate")} <input type="date" name="endDate" defaultValue={m.endDate ?? ""} />
              </label>{" "}
              <button type="submit">{t("save")}</button>
            </Form>
          </li>
        ))}
      </ul>
      <h3>{t("membership.add")}</h3>
      <Form method="post">
        <input type="hidden" name="intent" value="addMembership" />
        <label>
          {t("membership.season")}{" "}
          <select name="seasonId">
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          {t("membership.teamPreference")} <input name="teamPreference" />
        </label>{" "}
        <button type="submit">{t("membership.add")}</button>
      </Form>
    </Layout>
  );
}
