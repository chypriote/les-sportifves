import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { euros } from "../payments";
import { paymentsOfPerson } from "../payments.server";
import { requireAdherent } from "../session.server";
import type { Route } from "./+types/payments";

export async function loader({ request }: Route.LoaderArgs) {
  const { personId } = await requireAdherent(request);
  return { payments: await paymentsOfPerson(env.DB, personId) };
}

export default function Payments() {
  const t = useT();
  const fmt = useDates();
  const { payments } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("payments.title")}</Heading>
      <ul>
        {payments.map((p) => (
          <li key={p.id}>
            {p.seasonName} {p.tournamentDate && `(${t("tournament.title")} ${fmt.date(p.tournamentDate)})`} - {euros(p.amountCents)} € - {fmt.date(p.paidAt)}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
