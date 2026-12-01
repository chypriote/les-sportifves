import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { euros, groupBySeason, type SeasonPayments } from "../payments";
import { paymentsOfPerson } from "../payments.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/payments";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireRight(request, "adherent");
  return { seasons: groupBySeason(await paymentsOfPerson(env.DB, personId)) };
}

const svg = { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

function PaymentIcon({ tournament }: { tournament: boolean }) {
  return tournament ? (
    <svg {...svg}>
      <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 20h8M10 17h4" />
    </svg>
  ) : (
    <svg {...svg}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </svg>
  );
}

function SeasonCard({ season, open }: { season: SeasonPayments; open: boolean }) {
  const t = useT();
  const fmt = useDates();
  return (
    <details className="pay-card" open={open || undefined}>
      <summary>
        <span className="pay-title">{season.name}</span>
        <span className="pay-total">{euros(season.totalCents)} €</span>
      </summary>
      <ul className="pay-lines">
        {season.payments.map((p) => {
          const tournament = p.tournamentDate !== null;
          return (
            <li key={p.id}>
              <PaymentIcon tournament={tournament} />
              <span className="pay-label">
                {p.manualType ?? t(tournament ? "payments.tournament" : "payments.membership")}
                {p.manualType !== null && <span className="pill neutral">{t("payment.manual")}</span>}
                {p.unconfirmed && <span className="pill neutral">{t("payment.unconfirmed")}</span>}
              </span>
              <span className="pay-date">{fmt.date(p.paidAt)}</span>
              <span className="pay-amount">
                {p.priceName && <small className="payments-sub">{p.priceName}</small>}
                {euros(p.amountCents)} €
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export default function Payments() {
  const t = useT();
  const { seasons } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner title={t("payments.title")} />
      {seasons.length === 0 ? (
        <EmptyList columns={[t("payments.colDate"), t("payments.colLabel"), t("payments.colAmount")]} text={t("payments.empty")} />
      ) : (
        <div className="pay-seasons">
          {seasons.map((s) => (
            <SeasonCard key={s.seasonId} season={s} open={s.isCurrent} />
          ))}
        </div>
      )}
    </Layout>
  );
}
