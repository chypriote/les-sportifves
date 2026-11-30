import { env } from "cloudflare:workers";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { ArchiveIcon } from "../components/RoleIcons";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { formText } from "../form";
import { deleteOpenEvent, listOpenEvents, saveOpenEvent, type OpenEventView } from "../open-events.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-open-events";
import { today } from "../seasons.server";
import { dispatch, useErrorText } from "../action";


export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return { events: await listOpenEvents(env.DB), today: today() };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const id = formText(form, "id");
  const save = () => {
    const labels = form.getAll("linkLabel").map(String);
    const urls = form.getAll("linkUrl").map(String);
    return saveOpenEvent(env.DB, id || null, {
      name: formText(form, "name"),
      date: formText(form, "date"),
      startTime: formText(form, "startTime"),
      address: formText(form, "address"),
      description: formText(form, "description"),
      links: labels.map((label, i) => ({ label, url: urls[i] ?? "" })),
    });
  };
  return dispatch(form, { delete: () => deleteOpenEvent(env.DB, id), save, "": save });
}

type Event = OpenEventView;

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const PencilGlyph = () => (
  <Glyph>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </Glyph>
);
const LinkGlyph = () => (
  <Glyph>
    <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
  </Glyph>
);
const TrashGlyph = () => (
  <Glyph>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
  </Glyph>
);

function EventForm({ event, onDone }: { event: Event | null; onDone: () => void }) {
  const t = useT();
  const errorText = useErrorText();
  const fetcher = useFetcher<typeof action>();
  const [links, setLinks] = useState(() => (event?.links ?? []).map((l, i) => ({ key: i, ...l })));
  const nextKey = useRef(links.length);
  const dragging = useRef<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const result = fetcher.data;
  const failed = result && "error" in result && result.error ? result.error : null;
  useEffect(() => {
    if (fetcher.state === "idle" && result && !failed) onDone();
  }, [fetcher.state, result, failed, onDone]);
  const update = (key: number, patch: Partial<{ label: string; url: string }>) => setLinks((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const drop = (to: number) => {
    const from = dragging.current;
    dragging.current = null;
    if (from === null || from === to) return;
    setLinks((ls) => {
      const next = [...ls];
      next.splice(to, 0, next.splice(from, 1)[0]!);
      return next;
    });
  };
  return (
    <fetcher.Form method="post" className="admin-event-form">
      <input type="hidden" name="id" value={event?.id ?? ""} />
      {failed && <p role="alert" className="form-banner">{errorText(`openEvent.${failed}`)}</p>}
      <label>
        {t("openEvent.name")} <input name="name" defaultValue={event?.name ?? ""} required />
      </label>
      <div className="row">
        <label>
          {t("tournament.date")} <input type="date" name="date" defaultValue={event?.date ?? ""} required />
        </label>
        <label>
          {t("openEvent.time")} <input type="time" name="startTime" defaultValue={event?.startTime ?? ""} required />
        </label>
      </div>
      <label>
        {t("openEvent.address")} <input name="address" defaultValue={event?.address ?? ""} required />
      </label>
      <label>
        {t("openEvent.description")} <textarea name="description" rows={3} defaultValue={event?.description ?? ""} />
      </label>
      <div>
        <label>{t("openEvent.links")}</label>
        <ul className="link-rows">
          {links.map((l, i) => (
            <li key={l.key} className="link-row" onDragOver={(e) => e.preventDefault()} onDrop={() => drop(i)}>
              <span className="grip" draggable onDragStart={() => (dragging.current = i)} role="img" aria-label={t("openEvent.moveLink")}>
                ⋮⋮
              </span>
              <input name="linkLabel" value={l.label} onChange={(e) => update(l.key, { label: e.target.value })} placeholder={t("openEvent.linkLabel")} aria-label={t("openEvent.linkLabel")} />
              <input name="linkUrl" type="url" value={l.url} onChange={(e) => update(l.key, { url: e.target.value })} placeholder="https://" aria-label={t("openEvent.linkUrl")} />
              <button type="button" className="secondary icon-button" aria-label={t("openEvent.removeLink")} onClick={() => setLinks((ls) => ls.filter((x) => x.key !== l.key))}>
                <TrashGlyph />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="add-link" onClick={() => setLinks((ls) => [...ls, { key: nextKey.current++, label: "", url: "" }])}>
          + {t("openEvent.addLink")}
        </button>
      </div>
      {confirming ? (
        <div className="confirm-line" role="alert">
          <span>{t("openEvent.confirmDelete")}</span>
          <button type="submit" name="intent" value="delete" className="danger filled">
            {t("openEvent.confirmYes")}
          </button>
          <button type="button" className="secondary" onClick={() => setConfirming(false)}>
            {t("openEvent.cancel")}
          </button>
        </div>
      ) : (
        <div className="form-actions">
          <button type="submit" name="intent" value="save">
            {event ? t("save") : t("openEvent.create")}
          </button>
          <button type="button" className="secondary" onClick={onDone}>
            {t("openEvent.cancel")}
          </button>
          {event && (
            <button type="button" className="danger" onClick={() => setConfirming(true)}>
              {t("openEvent.delete")}
            </button>
          )}
        </div>
      )}
    </fetcher.Form>
  );
}

export default function AdminOpenEvents() {
  const t = useT();
  const fmt = useDates();
  const { events, today } = useLoaderData<typeof loader>();
  const [editing, setEditing] = useState<string | null>(null); // an event id, "new" or null
  const [query, setQuery] = useState("");
  const [showPast, setShowPast] = useState(false);
  const close = () => setEditing(null);
  const nextId = events.find((e) => e.date >= today)?.id;
  const matches = events.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));
  const shown = [...matches.filter((e) => e.date >= today), ...(showPast ? matches.filter((e) => e.date < today).reverse() : [])];
  return (
    <Layout>
      <PitchBanner
        title={t("admin.openEvents.title")}
        actions={
          <button type="button" onClick={() => setEditing("new")} aria-label={t("openEvent.new")}>
            + <span className="label">{t("openEvent.new")}</span>
          </button>
        }
      />
      <div className="tool-line">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("openEvent.search")} aria-label={t("openEvent.search")} />
        <button type="button" className="secondary icon-button" aria-pressed={showPast} aria-label={t("openEvent.showPast")} onClick={() => setShowPast(!showPast)}>
          <ArchiveIcon />
        </button>
      </div>
      <ul className="admin-event-cards">
        {editing === "new" && (
          <li className="admin-event editing">
            <EventForm event={null} onDone={close} />
          </li>
        )}
        {shown.map((e) => {
          const past = e.date < today;
          return (
            <li key={e.id} className={`admin-event${e.id === nextId ? " next" : ""}${past ? " past" : ""}${editing === e.id ? " editing" : ""}`}>
              {editing === e.id ? (
                <EventForm event={e} onDone={close} />
              ) : (
                <div className="admin-event-head">
                  <div>
                    <h2>
                      {e.name} {e.id === nextId && <span className="pill">{t("openEvent.next")}</span>}
                      {past && <span className="pill warn">{t("openEvent.past")}</span>}
                    </h2>
                    <p className="admin-event-meta">
                      {fmt.date(e.date)} · {fmt.time(e.startTime)} · {e.address}
                    </p>
                  </div>
                  <div className="admin-event-tools">
                    <span className="admin-event-count" aria-label={`${t("openEvent.linkCount")} : ${e.links.length}`}>
                      <LinkGlyph /> {e.links.length}
                    </span>
                    <button type="button" className="secondary icon-button" aria-label={t("openEvent.edit")} onClick={() => setEditing(e.id)}>
                      <PencilGlyph />
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Layout>
  );
}
