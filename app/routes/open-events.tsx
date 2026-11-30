import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { listOpenEvents, splitOpenEvents, type OpenEventView } from "../open-events.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/open-events";
import { today } from "../seasons.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "adherent");
  return splitOpenEvents(await listOpenEvents(env.DB), today());
}

function Links({ links }: { links: OpenEventView["links"] }) {
  if (!links.length) return null;
  return (
    <ul className="event-links">
      {links.map((l, i) => (
        <li key={i}>
          <a className="button" href={l.url}>
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function OpenEvents() {
  const t = useT();
  const fmt = useDates();
  const { next, upcoming, past } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <PitchBanner title={t("openEvents.title")} />
      {!next && !past.length ? (
        <EmptyList columns={[t("openEvents.date"), t("openEvent.name"), t("openEvent.time")]} text={t("openEvents.empty")} />
      ) : (
        <div className="reading">
          {next && (
            <section>
              <h2>{t("openEvents.next")}</h2>
              <article className="event-card event-next">
                <header>
                  <span className="pill">{t("openEvents.nextPill")}</span>
                </header>
                <div className="event-body">
                  <div className="date-badge" aria-hidden="true">
                    <strong>{fmt.badge(next.date).day}</strong>
                    <span>{fmt.badge(next.date).month}</span>
                  </div>
                  <div>
                    <h3>{next.name}</h3>
                    <p className="event-meta">
                      {fmt.date(next.date)} · {fmt.time(next.startTime)}
                    </p>
                    <p className="event-meta">{next.address}</p>
                    {next.description && <p className="event-description">{next.description}</p>}
                  </div>
                </div>
                <Links links={next.links} />
              </article>
            </section>
          )}
          {upcoming.length > 0 && (
            <section>
              <h2>{t("openEvents.upcoming")}</h2>
              <ul className="event-list">
                {upcoming.map((e) => (
                  <li key={e.id} className="event-card">
                    <h3>
                      {fmt.date(e.date)} · {e.name}
                    </h3>
                    <p className="event-meta">
                      {fmt.time(e.startTime)} · {e.address}
                    </p>
                    {e.description && <p className="event-description">{e.description}</p>}
                    <Links links={e.links} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2>{t("openEvents.past")}</h2>
              <ul className="event-past">
                {past.map((e) => (
                  <li key={e.id}>
                    {fmt.date(e.date)} · {e.name}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Layout>
  );
}
