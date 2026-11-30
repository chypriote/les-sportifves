import { env } from "cloudflare:workers";
import { Link, useLoaderData } from "react-router";
import { listFull, listShortForm } from "../adherents.server";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { requireAdherent, today } from "../session.server";
import type { Route } from "./+types/adherents";

// An Admin gets every field; an Adherent gets the short form only, so nothing else leaves the server.
export async function loader({ request }: Route.LoaderArgs) {
  const { view, personId } = await requireAdherent(request);
  if (view === "admin") return { full: true as const, rows: await listFull(env.DB, today()) };
  return { full: false as const, rows: await listShortForm(env.DB, today(), personId) };
}

export default function Adherents() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const data = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner title={t("adherents.title")} />
      {data.rows.length === 0 && (
        <EmptyList
          columns={[t("adherents.colName"), t("adherents.colTeams")]}
          text={t("adherents.empty")}
          action={data.full ? { to: `${prefix}/admin/people`, label: t("adherents.add") } : undefined}
        />
      )}
      <ul>
        {data.full
          ? data.rows.map((p) => (
              <li key={p.id}>
                <Link to={`${prefix}/admin/people/${p.id}`}>
                  {p.firstName} {p.surname}
                </Link>
                {[p.email, p.phone, p.gender && t(`gender.${p.gender}`), p.birthDate && fmt.date(p.birthDate), p.teamPreference, p.teams.join(", ")]
                  .filter(Boolean)
                  .map((v) => ` - ${v}`)}
              </li>
            ))
          : data.rows.map((p) => (
              <li key={p.id}>
                {p.name}
                {p.teams.length ? ` - ${p.teams.join(", ")}` : ""}
                {p.phone ? ` - ${p.phone}` : p.phoneLast4 ? ` - ${t("adherents.phoneEnd")} ${p.phoneLast4}` : ""}
              </li>
            ))}
      </ul>
    </Layout>
  );
}
