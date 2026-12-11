import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, useActionData, useLoaderData, useSearchParams } from "react-router";
import { PitchBanner } from "../components/PitchBanner";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { formText } from "../form";
import { nameKey } from "../licences";
import { getLicencesPage, importLicences, linkLicence, skipLicence } from "../licences.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-licences";
import { today } from "../seasons.server";
import { dispatch, useErrorText } from "../action";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return getLicencesPage(env.DB, today());
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  return dispatch(form, {
    import: async () => {
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) return { error: "licenceFile" as const };
      const result = await importLicences(env.DB, await file.text());
      return "error" in result ? { error: result.error } : { summary: result };
    },
    link: () => linkLicence(env.DB, formText(form, "number"), formText(form, "personId")),
    skip: async () => {
      await skipLicence(env.DB, formText(form, "number"));
      return {};
    },
  });
}

export default function AdminLicences() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const page = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "valid" | "expired">("all");
  const summary = result && "summary" in result ? result.summary : null;
  const showImport = params.has("import");
  const showMissing = params.has("missing");
  const here = `${prefix}/admin/licences`;
  const needle = nameKey(search);
  const rows = page.linked.filter(
    (l) =>
      (filter === "all" || (filter === "valid") === l.valid) &&
      (!needle || nameKey(`${l.firstName} ${l.surname} ${l.personName} ${l.number}`).includes(needle)),
  );
  const toLink = page.unlinked.length;
  return (
    <Layout>
      <PitchBanner
        title={t("licences.admin.title")}
        actions={
          <>
            <Link className="button secondary" to={`${here}?import=1`}>
              <span aria-hidden="true">⇪</span> <span className="label">{t("licences.importButton")}</span>
            </Link>
            <Link className="button" to={`${prefix}/admin/licences/new`}>
              <span aria-hidden="true">+</span> <span className="label">{t("licences.new")}</span>
            </Link>
          </>
        }
      />
      {result && "error" in result && result.error && <p role="alert">{errorText(result.error)}</p>}

      {showImport && (
        <section className="card">
          <Form method="post" encType="multipart/form-data">
            <input type="hidden" name="intent" value="import" />
            <label>
              {t("licences.file")} <input type="file" name="file" accept=".csv,text/csv" required />
            </label>
            <div className="form-actions">
              <button type="submit">{t("licences.import")}</button>
              <Link className="button secondary" to={here}>
                {t("licences.close")}
              </Link>
            </div>
          </Form>
        </section>
      )}
      {summary && (
        <div role="status" className="lic-bar lic-bar-ok">
          {t("licences.imported")} {summary.imported} - {t("licences.linked")} {summary.linked} - {t("licences.waiting")} {summary.waiting}
          {summary.errors.length > 0 && (
            <ul>
              {summary.errors.map((e) => (
                <li key={e.line}>
                  {t("licences.line")} {e.line}: {errorText(e.error)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {toLink > 0 && (
        <>
          <p className="lic-bar lic-bar-warn">
            {toLink === 1 ? t("licences.toLink.one") : t("licences.toLink").replace("{n}", String(toLink))}
          </p>
          <ul className="lic-handle">
            {page.unlinked.map((l) => (
              <li key={l.number}>
                <span>{l.number}</span>
                <strong>
                  {l.firstName} {l.surname}
                </strong>
                <span>{l.birthDate ? fmt.date(l.birthDate) : ""}</span>
                <Form method="post" className="lic-link">
                  <input type="hidden" name="intent" value="link" />
                  <input type="hidden" name="number" value={l.number} />
                  <select name="personId" aria-label={t("licences.person")} defaultValue={l.suggestion ?? ""}>
                    {l.suggestion === null && <option value="" disabled></option>}
                    {page.people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit">{t("licences.link")}</button>
                </Form>
                <Form method="post">
                  <input type="hidden" name="intent" value="skip" />
                  <input type="hidden" name="number" value={l.number} />
                  <button type="submit" className="secondary">
                    {t("licences.skip")}
                  </button>
                </Form>
              </li>
            ))}
          </ul>
        </>
      )}

      {page.missing.length > 0 && (
        <p className="lic-bar lic-bar-danger">
          <Link to={showMissing ? here : `${here}?missing=1`}>
            {t("licences.missingBar").replace("{n}", String(page.missing.length))} ›
          </Link>
        </p>
      )}
      {showMissing && (
        <table className="lic-table">
          <thead>
            <tr>
              <th>{t("licences.name")}</th>
              <th>{t("licences.team")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {page.missing.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`${prefix}/admin/people/${p.id}`}>{p.name}</Link>
                </td>
                <td>{p.teams.join(", ")}</td>
                <td>
                  <span className="pill warn">{p.reason === "expired" ? t("licences.expired") : t("licences.none")}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="lic-tools">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("licences.search")} aria-label={t("licences.search")} />
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label={t("licences.state")}>
          <option value="all">{t("licences.filter.all")}</option>
          <option value="valid">{t("licences.filter.valid")}</option>
          <option value="expired">{t("licences.filter.expired")}</option>
        </select>
      </div>
      <table className="lic-table">
        <thead>
          <tr>
            <th>{t("licences.number")}</th>
            <th>{t("licences.name")}</th>
            <th>{t("licences.person")}</th>
            <th></th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.number} className={l.valid ? undefined : "lic-expired"}>
              <td>{l.number}</td>
              <td>
                {l.firstName} {l.surname}{" "}
                {l.differs && (
                  <span title={t("licences.differs")} role="img" aria-label={t("licences.differs")} className="lic-warn">
                    ⚠
                  </span>
                )}
              </td>
              <td>{l.personName}</td>
              <td>
                <span title={l.valid ? t("licences.valid") : t("licences.expired")} role="img" aria-label={l.valid ? t("licences.valid") : t("licences.expired")}>
                  {l.valid ? "✓" : "✗"}
                </span>
              </td>
              <td>
                <Link to={`${prefix}/admin/licences/${encodeURIComponent(l.number)}`} title={t("licences.edit")} aria-label={t("licences.edit")}>
                  ✎
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Layout>
  );
}
