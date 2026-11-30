import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { PeopleCount } from "../components/PeopleCount";
import { PitchBanner } from "../components/PitchBanner";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdherent, requireSessionAccess } from "../session.server";
import {
  addInvitation,
  cancelSession,
  getDefaultInvitations,
  getSessionPage,
  inviteFirst,
  isSessionLead,
  registerAdherent,
  removeInvitation,
  saveNote,
  unregister,
} from "../sessions.server";
import type { Route } from "./+types/session";
import { today } from "../seasons.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { view, personId } = await requireAdherent(request);
  const isAdmin = view === "admin";
  const canEdit = isAdmin || (await isSessionLead(env.DB, personId, today()));
  const page = await getSessionPage(env.DB, params.id, today(), { canEdit, isAdmin });
  if (!page) throw new Response("Not found", { status: 404 });
  return { ...page, isAdmin, defaultInvitations: await getDefaultInvitations(env.DB) };
}

export async function action({ request, params }: Route.ActionArgs) {
  const access = await requireSessionAccess(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "add") return registerAdherent(env.DB, params.id, formText(form, "personId"), today());
  if (intent === "remove") {
    await unregister(env.DB, params.id, formText(form, "personId"));
    return {};
  }
  if (intent === "inviteFirst") {
    const typed = Number(formText(form, "count"));
    const count = formText(form, "count") === "" ? await getDefaultInvitations(env.DB) : typed;
    if (!Number.isInteger(count) || count < 0) return { error: "invitationCount" as const };
    return inviteFirst(env.DB, params.id, count);
  }
  if (intent === "invite") return addInvitation(env.DB, params.id, formText(form, "personId"), today());
  if (intent === "uninvite") return removeInvitation(env.DB, params.id, formText(form, "personId"));
  if (intent === "saveNote") {
    await saveNote(env.DB, params.id, access.personId, formText(form, "note"));
    return {};
  }
  if (intent === "cancel") {
    if (!access.isAdmin) throw new Response("Forbidden", { status: 403 });
    await cancelSession(env.DB, params.id);
    return {};
  }
  throw new Response("Bad request", { status: 400 });
}

type Side = "women" | "men" | null;

function Gender({ side }: { side: Side }) {
  const t = useT();
  if (!side) return null;
  return (
    <span className={`gender gender-${side === "women" ? "f" : "m"}`} role="img" aria-label={t(side === "women" ? "sessions.woman" : "sessions.man")}>
      {side === "women" ? "♀" : "♂"}
    </span>
  );
}

export default function Session() {
  const t = useT();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const { session, tally, registered, candidates, invited, note, canEdit, editable, isAdmin, defaultInvitations, adherentCounts } =
    useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const open = editable && !session.cancelled;
  const post = (intent: string, personId: string, button: React.ReactNode) => (
    <Form method="post" className="inline">
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="personId" value={personId} />
      {button}
    </Form>
  );
  const noteCard = (
    <div className="card">
      <h2>{t("sessions.note")}</h2>
      {editable ? (
        <Form method="post" className="note-form">
          <input type="hidden" name="intent" value="saveNote" />
          <textarea name="note" defaultValue={note?.text ?? ""} aria-label={t("sessions.note")} rows={4} />
          <button type="submit">{t("sessions.saveNote")}</button>
        </Form>
      ) : (
        <p>{note?.text ?? t("sessions.noNote")}</p>
      )}
      {note && (
        <p className="saved-by">
          {t("sessions.savedBy")} {note.savedBy}, <time dateTime={note.savedAt}>{fmt.dateTime(note.savedAt)}</time>
        </p>
      )}
    </div>
  );
  const participantsCard = (
    <div className="card">
      <h2>
        {t("sessions.participants")} <PeopleCount count={invited.length} label={t("sessions.participants")} />
        {canEdit && (
          <span className="tally">
            <Gender side="women" /> {tally.invited.women} <Gender side="men" /> {tally.invited.men}
          </span>
        )}
      </h2>
      {open && (
        <Form method="post" className="fill-form">
          <input type="hidden" name="intent" value="inviteFirst" />
          <button type="submit">{t("sessions.invite")}</button>
          <details>
            <summary>{t("sessions.changeCount")}</summary>
            <label>
              {t("sessions.inviteFirst")}
              <input type="number" name="count" min={0} placeholder={String(defaultInvitations)} />
            </label>
          </details>
        </Form>
      )}
      {invited.length === 0 && <p>{t("sessions.noInvited")}</p>}
      <ul className="chips">
        {invited.map((i) => (
          <li className="chip" key={"personId" in i ? i.personId : i.name}>
            <Gender side={i.side} /> {i.name}
          </li>
        ))}
      </ul>
    </div>
  );
  const registeredCard = canEdit && (
    <div className="card">
      <h2>
        {t("sessions.registered")} <PeopleCount count={registered.length} label={t("sessions.registered")} />
      </h2>
      {open && (
        <Form method="post" className="add-form">
          <input type="hidden" name="intent" value="add" />
          <select name="personId" aria-label={t("sessions.addPlaceholder")} required defaultValue="">
            <option value="" disabled>
              {t("sessions.addPlaceholder")}
            </option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit">{t("sessions.add")}</button>
        </Form>
      )}
      {registered.length === 0 && <p>{t("sessions.empty")}</p>}
      <ol className="registered">
        {registered.map((r) => (
          <li key={r.personId}>
            {open ? (
              post(
                r.invited ? "uninvite" : "invite",
                r.personId,
                <button type="submit" className="tick" aria-pressed={r.invited} aria-label={t(r.invited ? "sessions.untick" : "sessions.tick")}>
                  {r.invited ? "✓" : ""}
                </button>,
              )
            ) : (
              <span className="tick" aria-hidden="true">
                {r.invited ? "✓" : ""}
              </span>
            )}
            <span>
              <Gender side={r.side} /> {r.name}
            </span>
            <PeopleCount count={r.count} label={t("sessions.count")} />
            {open &&
              post(
                "remove",
                r.personId,
                <button type="submit" className="remove" aria-label={`${t("sessions.remove")} ${r.name}`}>
                  ✕
                </button>,
              )}
          </li>
        ))}
      </ol>
    </div>
  );
  return (
    <Layout>
      <p>
        <Link className="back-link" to={`${prefix}/sessions`}>
          ‹ {t("sessions.title")}
        </Link>
      </p>
      <PitchBanner title={fmt.date(session.date)} />
      {session.cancelled && (
        <p>
          <span className="pill danger">{t("sessions.state.cancelled")}</span>
        </p>
      )}
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {canEdit ? (
        <div className="session-columns">
          <div>{registeredCard}</div>
          <div>
            {participantsCard}
            {noteCard}
          </div>
        </div>
      ) : (
        <div className="session-single">
          {noteCard}
          {participantsCard}
        </div>
      )}
      {adherentCounts && (
        <div className="card">
          <h2>{t("sessions.counts")}</h2>
          <ul className="chips">
            {adherentCounts.map((c) => (
              <li className="chip" key={c.personId}>
                {c.name}: {c.count}
              </li>
            ))}
          </ul>
        </div>
      )}
      {isAdmin && open && (
        <Form method="post">
          <input type="hidden" name="intent" value="cancel" />
          <button type="submit" className="secondary">
            {t("sessions.cancel")}
          </button>
        </Form>
      )}
    </Layout>
  );
}
