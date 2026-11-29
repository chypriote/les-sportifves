import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { listLicenceNames } from "../licences.server";
import { requireSevenCaptain } from "../session.server";
import type { Route } from "./+types/captain-licences";

export async function loader({ request }: Route.LoaderArgs) {
  await requireSevenCaptain(request);
  return { licences: await listLicenceNames(env.DB) };
}

export default function CaptainLicences() {
  const t = useT();
  const { licences } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("licences.captain")}</Heading>
      <ul>
        {licences.map((l) => (
          <li key={l.number}>
            {l.firstName} {l.surname} - {l.number}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
