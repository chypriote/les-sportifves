import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { formText } from "../form";
import { getLicencesPage, importLicences, linkLicence, skipLicence } from "../licences.server";
import { requireAdmin, today } from "../session.server";
import type { Route } from "./+types/admin-licences";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return getLicencesPage(env.DB, today());
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "import") {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "licenceFile" as const };
    const result = await importLicences(env.DB, await file.text());
    return "error" in result ? { error: result.error } : { summary: result };
  }
  if (intent === "link") return linkLicence(env.DB, formText(form, "number"), formText(form, "personId"));
  if (intent === "skip") {
    await skipLicence(env.DB, formText(form, "number"));
    return {};
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminLicences() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const page = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const summary = result && "summary" in result ? result.summary : null;
  return (
    <Layout>
      <Heading>{t("licences.title")}</Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}

      <h2>{t("licences.import")}</h2>
      <Form method="post" encType="multipart/form-data">
        <input type="hidden" name="intent" value="import" />
        <label>
          {t("licences.file")} <input type="file" name="file" accept=".csv,text/csv" required />
        </label>{" "}
        <button type="submit">{t("licences.import")}</button>
      </Form>
      {summary && (
        <div role="status">
          <p>
            {t("licences.imported")} {summary.imported} - {t("licences.linked")} {summary.linked} - {t("licences.waiting")}{" "}
            {summary.waiting}
          </p>
          {summary.errors.length > 0 && (
            <ul>
              {summary.errors.map((e) => (
                <li key={e.line}>
                  {t("licences.line")} {e.line}: {t(`error.${e.error}`)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <h2>{t("licences.waiting")}</h2>
      <ul>
        {page.unlinked.map((l) => (
          <li key={l.number}>
            {l.number} - {l.firstName} {l.surname} {l.birthDate ? fmt.date(l.birthDate) : ""} {l.skipped ? `(${t("licences.skipped")})` : ""}
            <Form method="post">
              <input type="hidden" name="intent" value="link" />
              <input type="hidden" name="number" value={l.number} />
              <select name="personId" aria-label={t("licences.person")}>
                {page.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>{" "}
              <button type="submit">{t("licences.link")}</button>
            </Form>
            {!l.skipped && (
              <Form method="post">
                <input type="hidden" name="intent" value="skip" />
                <input type="hidden" name="number" value={l.number} />
                <button type="submit">{t("licences.skip")}</button>
              </Form>
            )}
          </li>
        ))}
      </ul>

      <h2>{t("licences.missing")}</h2>
      <ul>
        {page.missing.map((p) => (
          <li key={p.id}>
            <Link to={`${prefix}/admin/people/${p.id}`}>{p.name}</Link>
          </li>
        ))}
      </ul>

      <h2>{t("licences.all")}</h2>
      <p>
        <Link to={`${prefix}/admin/licences/new`}>{t("licences.add")}</Link>
      </p>
      <ul>
        {page.linked.map((l) => (
          <li key={l.number}>
            <Link to={`${prefix}/admin/licences/${encodeURIComponent(l.number)}`}>{l.number}</Link> - {l.firstName} {l.surname}{" "}
            {l.birthDate ? fmt.date(l.birthDate) : ""} - {l.state} {fmt.date(l.validFrom)} / {fmt.date(l.validUntil)} - {l.personName}
            {l.valid ? "" : ` - ${t("licences.notValid")}`}
            {l.differs ? ` - ${t("licences.differs")}` : ""}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
