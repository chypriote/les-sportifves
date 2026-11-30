import { env } from "cloudflare:workers";
import { useEffect, useState } from "react";
import { Form, useActionData, useFetcher, useLoaderData } from "react-router";
import { FormBanner } from "../components/FormBanner";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { formText } from "../form";
import { useT } from "../i18n";
import { requireRight } from "../session.server";
import { addLogin, deleteLogin, editLogin, listVault, restoreDeleted, restoreVersion, revealPassword, type LoginFields } from "../vault.server";
import type { Route } from "./+types/admin-vault";

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireRight(request, "admin");
  return listVault(env.DB, actor.personId);
}

const fieldsOf = (form: FormData): LoginFields => ({
  service: formText(form, "service"),
  link: formText(form, "link"),
  username: formText(form, "username"),
  password: String(form.get("password") ?? ""),
  note: formText(form, "note"),
});

export async function action({ request }: Route.ActionArgs) {
  const actor = await requireRight(request, "admin");
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "id");
  if (intent === "add") return addLogin(env.DB, env.VAULT_KEY, actor.personId, fieldsOf(form));
  if (intent === "edit") return editLogin(env.DB, env.VAULT_KEY, actor.personId, id, fieldsOf(form));
  if (intent === "reveal") return revealPassword(env.DB, env.VAULT_KEY, actor.personId, id);
  if (intent === "restoreVersion") return restoreVersion(env.DB, actor.personId, id);
  if (intent === "delete") return deleteLogin(env.DB, actor.personId, id);
  if (intent === "restoreDeleted") return restoreDeleted(env.DB, actor.personId, id);
  throw new Response("Bad request", { status: 400 });
}

type Login = Awaited<ReturnType<typeof listVault>>["logins"][number];

function Fields({ login }: { login?: Login }) {
  const t = useT();
  return (
    <>
      <label>
        {t("vault.service")}
        <input name="service" defaultValue={login?.service} required />
      </label>
      <label>
        {t("vault.link")}
        <input name="link" type="url" defaultValue={login?.link} />
      </label>
      <label>
        {t("vault.username")}
        <input name="username" defaultValue={login?.username} autoComplete="off" />
      </label>
      <label>
        {t("vault.password")}
        <input name="password" type="password" autoComplete="new-password" required={!login} />
        {login && <small className="muted">{t("vault.passwordKeep")}</small>}
      </label>
      <label>
        {t("vault.note")}
        <textarea name="note" defaultValue={login?.note} rows={2} />
      </label>
    </>
  );
}

// Show and Copy ask the server for the password; the page never holds it until then.
function Reveal({ id }: { id: string }) {
  const t = useT();
  const fetcher = useFetcher<typeof action>();
  const [mode, setMode] = useState<"show" | "copy" | null>(null);
  const data = fetcher.data;
  const password = data && "password" in data && typeof data.password === "string" ? data.password : null;
  const shown = mode === "show" ? password : null;
  useEffect(() => {
    if (mode === "copy" && password !== null) void navigator.clipboard.writeText(password);
  }, [data, mode, password]);
  const ask = (next: "show" | "copy") => {
    setMode(next);
    fetcher.submit({ intent: "reveal", id }, { method: "post" });
  };
  return (
    <span className="vault-reveal">
      {shown === null ? (
        <button type="button" className="secondary" onClick={() => ask("show")}>
          {t("vault.show")}
        </button>
      ) : (
        <>
          <code>{shown}</code>
          <button type="button" className="secondary" onClick={() => setMode(null)}>
            {t("vault.hide")}
          </button>
        </>
      )}
      <button type="button" className="secondary" onClick={() => ask("copy")}>
        {t("vault.copy")}
      </button>
    </span>
  );
}

export default function AdminVault() {
  const t = useT();
  const { dateTime } = useDates();
  const { logins, deleted } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const error = result && "error" in result ? result.error : undefined;
  return (
    <Layout>
      <PitchBanner title={t("vault.title")} />
      {error && <FormBanner>{t(`error.${error}`)}</FormBanner>}
      <details className="card">
        <summary>{t("vault.add")}</summary>
        <Form method="post">
          <Fields />
          <button name="intent" value="add">
            {t("save")}
          </button>
        </Form>
      </details>
      {logins.length === 0 && <p>{t("vault.empty")}</p>}
      {logins.map((l) => (
        <section className="card vault-login" key={l.id}>
          <h2>{l.link ? <a href={l.link} target="_blank" rel="noreferrer">{l.service}</a> : l.service}</h2>
          {l.username && <p>{t("vault.username")}: <code>{l.username}</code></p>}
          {l.note && <p>{l.note}</p>}
          <Reveal id={l.id} />
          <p className="muted">
            {t("vault.changed")} {l.changedBy}, {dateTime(l.changedAt)}. {t("vault.revealsMonth")}: {l.revealsThisMonth}.
          </p>
          {l.lastReveals.length > 0 && (
            <ul className="muted">
              {l.lastReveals.map((r) => (
                <li key={r.name}>
                  {t("vault.lastReveal")} {r.name}: {dateTime(r.at)}
                </li>
              ))}
            </ul>
          )}
          <details>
            <summary>{t("vault.edit")}</summary>
            <Form method="post">
              <input type="hidden" name="id" value={l.id} />
              <Fields login={l} />
              <button name="intent" value="edit">
                {t("save")}
              </button>
            </Form>
          </details>
          <Form method="post">
            <input type="hidden" name="id" value={l.id} />
            {l.canRestoreVersion && (
              <button className="secondary" name="intent" value="restoreVersion">
                {t("vault.restoreVersion")}
              </button>
            )}
            <button
              className="secondary danger"
              name="intent"
              value="delete"
              onClick={(e) => {
                if (!window.confirm(t("vault.confirmDelete"))) e.preventDefault();
              }}
            >
              {t("vault.delete")}
            </button>
          </Form>
        </section>
      ))}
      {deleted.length > 0 && (
        <section className="card">
          <h2>{t("vault.deleted")}</h2>
          <p className="muted">{t("vault.deletedHint")}</p>
          {deleted.map((l) => (
            <Form method="post" key={l.id}>
              <input type="hidden" name="id" value={l.id} />
              {l.service}
              <button className="secondary" name="intent" value="restoreDeleted">
                {t("vault.restoreDeleted")}
              </button>
            </Form>
          ))}
        </section>
      )}
    </Layout>
  );
}
