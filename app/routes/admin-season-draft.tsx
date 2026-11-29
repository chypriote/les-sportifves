import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { draftPool, getDraftSeason } from "../seasons.server";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-season-draft";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const draft = await getDraftSeason(env.DB);
  return { draft, pool: draft ? await draftPool(env.DB, draft.id) : [] };
}

export default function AdminSeasonDraft() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { draft, pool } = useLoaderData<typeof loader>();
  if (!draft) {
    return (
      <Layout>
        <Heading>{t("seasons.draft")}</Heading>
        <p>{t("seasons.noDraft")}</p>
        <Link to={`${prefix}/admin/seasons`}>{t("admin.seasons.title")}</Link>
      </Layout>
    );
  }
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/seasons`}>{t("admin.seasons.title")}</Link>
      </p>
      <Heading>
        {t("seasons.draft")} {draft.name}
      </Heading>
      <p>
        {fmt.date(draft.startDate)} / {fmt.date(draft.endDate)}
      </p>
      <ul>
        <li>
          <Link to={`${prefix}/admin/teams?season=${draft.id}`}>{t("admin.teams.title")}</Link>
        </li>
        <li>
          <Link to={`${prefix}/admin/championnat?season=${draft.id}`}>{t("admin.championnat.title")}</Link>
        </li>
      </ul>
      <h2>{t("seasons.pool")}</h2>
      {pool.length === 0 && <p>{t("seasons.poolEmpty")}</p>}
      <table>
        <thead>
          <tr>
            <th>{t("seasons.person")}</th>
            <th>{t("seasons.previousTeams")}</th>
            <th>{t("seasons.captainLast")}</th>
            <th>{t("membership.teamPreference")}</th>
          </tr>
        </thead>
        <tbody>
          {pool.map((p) => (
            <tr key={p.personId}>
              <td>
                <Link to={`${prefix}/admin/people/${p.personId}`}>
                  {p.firstName} {p.surname}
                </Link>
              </td>
              <td>{p.previousTeams.join(", ")}</td>
              <td>{p.captainLastSeason ? t("seasons.captainLast") : ""}</td>
              <td>{p.teamPreference ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Layout>
  );
}
