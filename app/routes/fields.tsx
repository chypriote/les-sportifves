import { env } from "cloudflare:workers";
import { useState, type DragEvent } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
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
      <Heading>{t("fields.title")}</Heading>
      {isAdmin && <Link to={`${prefix}/fields/new`}>{t("fields.new")}</Link>}
      {shown.length === 0 ? (
        <p>{t("fields.empty")}</p>
      ) : (
        <ul>
          {shown.map((f) => (
            <li
              key={f.id}
              draggable={isAdmin && dragged === f.id}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", f.id)}
              onDragEnd={() => setDragged(null)}
              onDragOver={isAdmin ? (e) => e.preventDefault() : undefined}
              onDrop={isAdmin ? (e) => drop(e, f.id) : undefined}
            >
              {isAdmin && (
                <span
                  role="img"
                  aria-label={t("fields.move")}
                  title={t("fields.move")}
                  onPointerDown={() => setDragged(f.id)}
                >
                  ⠿{" "}
                </span>
              )}
              <Link to={`${prefix}/fields/${f.id}${f.isUsed ? "" : "/edit"}`}>{f.name}</Link>
              {!f.isUsed && ` (${t("fields.away")})`}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
