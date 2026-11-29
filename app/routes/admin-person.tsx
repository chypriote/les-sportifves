import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { PersonFields } from "../components/PersonFields";
import { listCertificates, uploadCertificate, uploadPhoto } from "../documents.server";
import { formText } from "../form";
import { addNote, deleteNote, editNote, listNotes } from "../notes.server";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import {
  addMembership,
  getPersonPage,
  membershipFields,
  parsePersonForm,
  setAdmin,
  updateMembership,
  updatePerson,
} from "../people.server";
import { euros } from "../payments";
import { proRataFor } from "../payments.server";
import { setSessionLead } from "../sessions.server";
import { requireAdminPerson, today } from "../session.server";
import type { Route } from "./+types/admin-person";

const uploadedFile = (form: FormData, name: string) => {
  const value = form.get(name);
  return value instanceof File ? value : new File([], "");
};

export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireAdminPerson(request);
  const page = await getPersonPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return {
    ...page,
    notes: await listNotes(env.DB, actor.id, params.id),
    proRata: await proRataFor(env.DB, params.id),
    certificates: await listCertificates(env.DB, params.id),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const actor = await requireAdminPerson(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "addNote") return addNote(env.DB, actor.id, params.id, formText(form, "body"));
  if (intent === "editNote") return editNote(env.DB, actor.id, formText(form, "noteId"), formText(form, "body"));
  if (intent === "deleteNote") return deleteNote(env.DB, actor.id, formText(form, "noteId"));
  if (intent === "uploadPhoto") return uploadPhoto(env.DB, env.FILES, "admin", params.id, uploadedFile(form, "file"));
  if (intent === "uploadCertificate") {
    return uploadCertificate(env.DB, env.FILES, "admin", {
      personId: params.id,
      seasonId: formText(form, "seasonId"),
      validUntil: formText(form, "validUntil"),
      file: uploadedFile(form, "file"),
    });
  }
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
  if (intent === "setSessionLead") {
    return setSessionLead(env.DB, params.id, formText(form, "seasonId"), form.get("isLead") === "on", today());
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminPerson() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { person, memberships, seasons, notes, proRata, certificates } = useLoaderData<typeof loader>();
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
              {m.endDate && proRata[m.seasonId] !== undefined && (
                <p>
                  {t("payment.proRata")}: {euros(proRata[m.seasonId])} €
                </p>
              )}
            </Form>
            <Form method="post">
              <input type="hidden" name="intent" value="setSessionLead" />
              <input type="hidden" name="seasonId" value={m.seasonId} />
              <label>
                <input type="checkbox" name="isLead" defaultChecked={m.isSessionLead} /> {t("sessions.lead")}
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

      <h2>{t("docs.photo")}</h2>
      {person.photoKey ? (
        <p>
          <img src={`/person-files/photo/${person.id}`} alt="" width={120} />
        </p>
      ) : (
        <p>{t("docs.noPhoto")}</p>
      )}
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="uploadPhoto" />
        <label>
          {t("docs.photoUpload")} <input type="file" name="file" accept="image/*" required />
        </label>{" "}
        <button type="submit">{t("docs.upload")}</button>
      </Form>

      <h2>{t("docs.certificates")}</h2>
      {certificates.length === 0 && <p>{t("docs.none")}</p>}
      <ul>
        {certificates.map((c) => (
          <li key={c.id}>
            <a href={`/person-files/certificate/${c.id}`}>{c.seasonName}</a> - {t("docs.validUntil")} {fmt.date(c.validUntil)}
          </li>
        ))}
      </ul>
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="uploadCertificate" />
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
          {t("docs.validUntil")} <input type="date" name="validUntil" required />
        </label>{" "}
        <label>
          {t("docs.certificateFile")} <input type="file" name="file" accept="image/*,application/pdf" required />
        </label>{" "}
        <button type="submit">{t("docs.upload")}</button>
      </Form>

      <h2>{t("notes.title")}</h2>
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            <p>
              {n.authorName} · {fmt.date(n.createdAt)}
            </p>
            {n.canEdit ? (
              <>
                <Form method="post">
                  <input type="hidden" name="intent" value="editNote" />
                  <input type="hidden" name="noteId" value={n.id} />
                  <textarea name="body" defaultValue={n.body} required />{" "}
                  <button type="submit">{t("save")}</button>
                </Form>
                <Form method="post">
                  <input type="hidden" name="intent" value="deleteNote" />
                  <input type="hidden" name="noteId" value={n.id} />
                  <button type="submit">{t("notes.delete")}</button>
                </Form>
              </>
            ) : (
              <p>{n.body}</p>
            )}
          </li>
        ))}
      </ul>
      <Form method="post">
        <input type="hidden" name="intent" value="addNote" />
        <label>
          {t("notes.add")} <textarea name="body" required />
        </label>{" "}
        <button type="submit">{t("notes.add")}</button>
      </Form>
    </Layout>
  );
}
