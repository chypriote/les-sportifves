import { env } from "cloudflare:workers";
import { useState, type ReactNode } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { KitFields } from "../components/ColourRow";
import { Jerseys } from "../components/Jersey";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { deleteOpponent, listOpponents, renameOpponent, setOpponentArchived, setOpponentKits } from "../fixtures.server";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-opponents";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const params = new URL(request.url).searchParams;
  const showArchived = params.get("archived") === "1";
  return { showArchived, selectedId: params.get("id"), opponents: await listOpponents(env.DB, showArchived) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "id");
  if (intent === "save") {
    const renamed = await renameOpponent(env.DB, id, formText(form, "name"));
    if (renamed.error) return renamed;
    return setOpponentKits(env.DB, id, { home: form.getAll("kitHome").map(String), away: form.getAll("kitAway").map(String) });
  }
  if (intent === "archive") return setOpponentArchived(env.DB, id, true);
  if (intent === "unarchive") return setOpponentArchived(env.DB, id, false);
  if (intent === "delete") return deleteOpponent(env.DB, id);
  throw new Response("Bad request", { status: 400 });
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const ArchiveIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
  </Svg>
);
const TrashIcon = () => (
  <Svg>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Svg>
);
const CalendarIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Svg>
);

export default function AdminOpponents() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { opponents, showArchived, selectedId } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [search, setSearch] = useState("");
  const base = `${prefix}/admin/opponents`;
  const archivedQuery = showArchived ? "archived=1" : "";
  const href = (id?: string) => {
    const query = [archivedQuery, id ? `id=${id}` : ""].filter(Boolean).join("&");
    return query ? `${base}?${query}` : base;
  };
  const shown = opponents.filter((o) => o.name.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = opponents.find((o) => o.id === selectedId) ?? (selectedId ? undefined : opponents[0]);
  // On a phone the card is a page of its own once an Opponent is picked; otherwise the list shows.
  const cardOpen = Boolean(selectedId && selected);
  return (
    <Layout>
      <PitchBanner title={t("admin.opponents.title")} />
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <div className="opponent-admin" data-card-open={cardOpen}>
        <section className="card opponent-admin-list">
          <div className="opponent-admin-tools">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("admin.opponents.search")} aria-label={t("admin.opponents.search")} />
            <Link
              className={`icon-button${showArchived ? " active" : ""}`}
              to={showArchived ? (selectedId ? `${base}?id=${selectedId}` : base) : `${base}?archived=1${selectedId ? `&id=${selectedId}` : ""}`}
              title={t(showArchived ? "admin.opponents.hideArchived" : "admin.opponents.showArchived")}
              aria-label={t(showArchived ? "admin.opponents.hideArchived" : "admin.opponents.showArchived")}
              aria-current={showArchived ? "true" : undefined}
            >
              <ArchiveIcon />
            </Link>
          </div>
          {shown.length === 0 && <p>{t("admin.opponents.empty")}</p>}
          <ul>
            {shown.map((o) => (
              <li key={o.id}>
                <Link to={href(o.id)} aria-current={selected?.id === o.id ? "true" : undefined}>
                  <Jerseys format="seven" home={o.kitHome} away={o.kitAway} />
                  <span className="opponent-admin-name">
                    {o.archived && (
                      <span title={t("opponent.archived")} role="img" aria-label={t("opponent.archived")}>
                        <ArchiveIcon />
                      </span>
                    )}
                    {o.name}
                  </span>
                  <span className="team-count">
                    <CalendarIcon />
                    {o.fixtureCount}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {selected && (
          <section className="card opponent-admin-card" key={selected.id}>
            <Link className="opponent-admin-back" to={href()}>
              ‹ {t("admin.opponents.title")}
            </Link>
            <Form method="post">
              <input type="hidden" name="id" value={selected.id} />
              <label>
                {t("fixtures.opponent")}
                <input name="name" defaultValue={selected.name} required />
              </label>
              <Jerseys format="seven" home={selected.kitHome} away={selected.kitAway} />
              <KitFields format="seven" home={selected.kitHome} away={selected.kitAway} />
              <p className="team-count">
                <CalendarIcon />
                {selected.fixtureCount} {t("admin.opponents.matches")}
              </p>
              <div className="form-actions opponent-admin-actions">
                <button name="intent" value="save">
                  {t("save")}
                </button>
                <button className="secondary" name="intent" value={selected.archived ? "unarchive" : "archive"} title={t(selected.archived ? "opponent.unarchive" : "opponent.archive")}>
                  <ArchiveIcon />
                  <span className="label">{t(selected.archived ? "opponent.unarchive" : "opponent.archive")}</span>
                </button>
                <button
                  className="secondary danger"
                  name="intent"
                  value="delete"
                  disabled={selected.fixtureCount > 0}
                  title={t("admin.opponents.delete")}
                  onClick={(e) => {
                    if (!window.confirm(t("admin.opponents.confirmDelete"))) e.preventDefault();
                  }}
                >
                  <TrashIcon />
                  <span className="label">{t("admin.opponents.delete")}</span>
                </button>
              </div>
              {selected.fixtureCount > 0 && <p className="muted">{t("admin.opponents.hasFixtures")}</p>}
            </Form>
          </section>
        )}
      </div>
    </Layout>
  );
}
