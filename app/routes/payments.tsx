import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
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
  const { payments } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("payments.title")}</Heading>
      <ul>
        {payments.map((p) => (
          <li key={p.id}>
            {p.seasonName} {p.tournamentDate && `(${t("tournament.title")} ${p.tournamentDate})`} - {euros(p.amountCents)} € - {p.paidAt}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
