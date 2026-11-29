import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { listOpenEvents } from "../open-events.server";
import { requireAdherent } from "../session.server";
import type { Route } from "./+types/open-events";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdherent(request);
  return { events: await listOpenEvents(env.DB) };
}

export default function OpenEvents() {
  const t = useT();
  const { events } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t("openEvents.title")}</Heading>
      <ul>
        {events.map((e) => (
          <li key={e.id}>
            {e.date} {e.startTime} - {e.name} - {e.fieldName}
            {e.registrationUrl && (
              <>
                {" "}
                <a href={e.registrationUrl}>{t("openEvent.url")}</a>
              </>
            )}
          </li>
        ))}
      </ul>
    </Layout>
  );
}
