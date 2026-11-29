import { Link } from "react-router";
import { useT } from "../i18n";

export type FixtureRow = {
  id: string;
  date: string;
  kickoff: string;
  isHome: boolean;
  status: "scheduled" | "postponed" | "cancelled";
  note: string | null;
  ourScore: number | null;
  theirScore: number | null;
  opponent: string;
  field: string;
};

// editPrefix is set for Admins: each row then links to its edit page.
export function FixtureList({ fixtures, editPrefix }: { fixtures: FixtureRow[]; editPrefix?: string }) {
  const t = useT();
  return (
    <section>
      <h2>{t("fixtures.title")}</h2>
      {fixtures.length === 0 ? (
        <p>{t("fixtures.empty")}</p>
      ) : (
        <ul>
          {fixtures.map((f) => (
            <li key={f.id}>
              {f.date} {f.kickoff} - {f.isHome ? t("fixtures.home") : t("fixtures.away")} {t("fixtures.vs")} {f.opponent} ({f.field})
              {f.ourScore !== null && ` - ${f.ourScore}-${f.theirScore}`}
              {f.status !== "scheduled" && ` [${t(`fixtures.status.${f.status}`)}]`}
              {f.status === "postponed" && f.note && ` ${f.note}`}
              {editPrefix && (
                <>
                  {" "}
                  <Link to={`${editPrefix}/${f.id}`}>{t("fixtures.edit")}</Link>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
