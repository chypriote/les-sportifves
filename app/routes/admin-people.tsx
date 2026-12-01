import { env } from "cloudflare:workers";
import { Form, Link, useLoaderData } from "react-router";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { ArchiveIcon, PlusIcon, RoleIcons, WarnIcon } from "../components/RoleIcons";
import { useLang, useT } from "../i18n";
import { listAdminPeople } from "../people.server";
import { listTeams } from "../teams.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-people";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const params = new URL(request.url).searchParams;
  const base = { query: params.get("q") ?? "", team: params.get("team") ?? "", former: params.get("former") === "1" };
  const adherent = params.get("adherent");
  const filter = { ...base, adherent: adherent === "yes" || adherent === "no" ? adherent : "" } as const;
  const [people, teams] = await Promise.all([listAdminPeople(env.DB, today(), filter), listTeams(env.DB, today())]);
  return { people, filter, teamNames: teams.map((team) => team.name) };
}

export default function AdminPeople() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { people, filter, teamNames } = useLoaderData<typeof loader>();
  const toggle = new URLSearchParams();
  if (filter.query) toggle.set("q", filter.query);
  if (filter.team) toggle.set("team", filter.team);
  if (filter.adherent) toggle.set("adherent", filter.adherent);
  if (!filter.former) toggle.set("former", "1");
  const toggleLabel = t(filter.former ? "admin.people.hideFormer" : "admin.people.showFormer");
  const columns = [t("admin.people.name"), t("admin.people.team"), t("admin.people.email")];
  return (
    <Layout>
      <PitchBanner
        title={t("admin.people.title")}
        actions={
          <Link className="button" to={`${prefix}/admin/people/new`}>
            <PlusIcon />
            <span className="label">{t("admin.people.new")}</span>
          </Link>
        }
      />
      <Form method="get" className="tool-line" role="search">
        <input type="search" name="q" defaultValue={filter.query} placeholder={t("admin.people.search")} aria-label={t("admin.people.search")} />
        <select name="team" defaultValue={filter.team} aria-label={t("admin.people.team")} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          <option value="">{t("admin.people.team")}</option>
          {teamNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select name="adherent" defaultValue={filter.adherent} aria-label={t("admin.people.adherent")} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          <option value="">{t("admin.people.adherent")}</option>
          <option value="yes">{t("admin.people.adherentYes")}</option>
          <option value="no">{t("admin.people.adherentNo")}</option>
        </select>
        {filter.former && <input type="hidden" name="former" value="1" />}
        <Link
          className="button secondary icon-button"
          to={`?${toggle}`}
          aria-current={filter.former ? "true" : undefined}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          <ArchiveIcon />
        </Link>
      </Form>
      {people.length === 0 ? (
        <EmptyList columns={columns} text={t("admin.people.empty")} action={{ to: `${prefix}/admin/people/new`, label: t("admin.people.new") }} />
      ) : (
        <table className="people-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td className="person-name">
                  {p.missingLicence && (
                    <span className="missing-licence" title={t("admin.people.noLicence")} role="img" aria-label={t("admin.people.noLicence")}>
                      <WarnIcon />
                    </span>
                  )}
                  <RoleIcons isAdmin={p.isAdmin} isCaptain={p.isCaptain} isFormer={p.isFormer} />
                  <Link to={`${prefix}/admin/people/${p.id}`}>
                    {p.firstName} {p.surname}
                  </Link>
                </td>
                <td>{p.teamNames.join(", ")}</td>
                <td>{p.email}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Layout>
  );
}
