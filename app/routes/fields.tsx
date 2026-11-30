import { env } from "cloudflare:workers";
import { useState, type DragEvent } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { listFields, reorderFields } from "../fields.server";
import { prefixFor, useLang, useT } from "../i18n";
import { currentView, signInRedirect } from "../session.server";
import type { Route } from "./+types/fields";

export async function loader({ request }: Route.LoaderArgs) {
  const view = await currentView(request);
  if (!view) throw signInRedirect(request);
  return { view, fields: await listFields(env.DB, view) };
}

export async function action({ request }: Route.ActionArgs) {
  const view = await currentView(request);
  if (!view) throw signInRedirect(request);
  const form = await request.formData();
  await reorderFields(env.DB, view, form.getAll("id").map(String));
  return { ok: true };
}

export default function Fields() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { view, fields } = useLoaderData<typeof loader>();
  const fetcher = useFetcher();
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const isAdmin = view === "admin";
  const known = fields.map((f) => f.id);
  const ids = order ? [...order.filter((id) => known.includes(id)), ...known.filter((id) => !order.includes(id))] : known;
  const shown = ids.flatMap((id) => fields.find((f) => f.id === id) ?? []);

  function drop(event: DragEvent, target: string) {
    event.preventDefault();
    if (!dragged || dragged === target) return;
    const next = ids.filter((id) => id !== dragged);
    next.splice(next.indexOf(target) + (ids.indexOf(dragged) < ids.indexOf(target) ? 1 : 0), 0, dragged);
    setOrder(next);
    setDragged(null);
    fetcher.submit(next.map((id) => ["id", id]), { method: "post" });
  }

  return (
    <Layout>
      <PitchBanner
        title={t("fields.title")}
        actions={
          isAdmin && (
            <Link className="button" to={`${prefix}/fields/new`}>
              <span className="label">{t("fields.new")}</span>
            </Link>
          )
        }
      />
      {shown.length === 0 ? (
        <p>{t("fields.empty")}</p>
      ) : (
        <ul className="field-cards">
          {shown.map((f) => (
            <li
              key={f.id}
              className="field-card"
              data-dragging={dragged === f.id || undefined}
              draggable={isAdmin && dragged === f.id}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", f.id)}
              onDragEnd={() => setDragged(null)}
              onDragOver={isAdmin ? (e) => e.preventDefault() : undefined}
              onDrop={isAdmin ? (e) => drop(e, f.id) : undefined}
            >
              {f.coverId ? (
                <img className="field-cover" src={`/files/${f.coverId}`} alt="" loading="lazy" />
              ) : (
                <span className="field-cover" aria-hidden="true" />
              )}
              <div className="field-body">
                <div className="field-title">
                  {isAdmin && (
                    <span
                      className="grip"
                      role="img"
                      aria-label={t("fields.move")}
                      title={t("fields.move")}
                      onPointerDown={() => setDragged(f.id)}
                    >
                      <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true" fill="currentColor">
                        {[2, 7, 12].flatMap((y) => [2, 6].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" />))}
                      </svg>
                    </span>
                  )}
                  <h2>
                    <Link className="field-card-link" to={`${prefix}/fields/${f.id}`}>
                      {f.name}
                    </Link>
                  </h2>
                  {f.mapsUrl && (
                    <a className="field-maps" href={f.mapsUrl} rel="noopener noreferrer" title={t("fields.maps")} aria-label={t("fields.maps")}>
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M8 14.5s5-4.3 5-8a5 5 0 0 0-10 0c0 3.7 5 8 5 8z" />
                        <circle cx="8" cy="6.5" r="1.8" />
                      </svg>
                    </a>
                  )}
                </div>
                <p className="field-address">{f.address}</p>
                <p className="field-formats">
                  {f.fiveASide && <span className="pill neutral">{t("teams.five")}</span>}
                  {f.sevenASide && <span className="pill neutral">{t("teams.seven")}</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
