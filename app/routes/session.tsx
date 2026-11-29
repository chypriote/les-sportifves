import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { prefixFor, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdherent, requireSessionAccess, today } from "../session.server";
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

export default function Session() {
  const t = useT();
  const fmt = useDates();
  const prefix = prefixFor(useLang());
  const { session, tally, registered, candidates, invitable, invited, note, canEdit, editable, isAdmin, defaultInvitations, adherentCounts } =
    useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const mark = (side: "women" | "men" | null) =>
    side && (
      <span role="img" aria-label={t(side === "women" ? "sessions.woman" : "sessions.man")}>
        {side === "women" ? "♀" : "♂"}{" "}
      </span>
    );
  const tallyText = (n: { women: number; men: number }) =>
    t("sessions.tally").replace("{women}", String(n.women)).replace("{men}", String(n.men));
  const post = (intent: string, personId: string, label: string) => (
    <Form method="post" className="inline">
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="personId" value={personId} />
      <button type="submit">{label}</button>
    </Form>
  );
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/sessions`}>{t("sessions.back")}</Link>
      </p>
      <Heading>
        {fmt.date(session.date)}
        {session.cancelled ? ` - ${t("sessions.cancelled")}` : ""}
      </Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {isAdmin && editable && !session.cancelled && (
        <Form method="post">
          <input type="hidden" name="intent" value="cancel" />
          <button type="submit">{t("sessions.cancel")}</button>
        </Form>
      )}
      <h2>{t("sessions.note")}</h2>
      {editable ? (
        <Form method="post">
          <input type="hidden" name="intent" value="saveNote" />
          <textarea name="note" defaultValue={note?.text ?? ""} aria-label={t("sessions.note")} rows={4} />{" "}
          <button type="submit">{t("sessions.saveNote")}</button>
        </Form>
      ) : (
        <p>{note?.text ?? t("sessions.noNote")}</p>
      )}
      {note && (
        <p>
          {t("sessions.savedBy")} {note.savedBy}, <time dateTime={note.savedAt}>{fmt.dateTime(note.savedAt)}</time>
        </p>
      )}
      <h2>{t("sessions.invited")}</h2>
      <p>{tallyText(tally.invited)}</p>
      {invited.length === 0 && <p>{t("sessions.noInvited")}</p>}
      <ul>
        {invited.map((i) => (
          <li key={"personId" in i ? i.personId : i.name}>
            {mark(i.side)}
            {i.name} {editable && "personId" in i && post("uninvite", i.personId, t("sessions.uninvite"))}
          </li>
        ))}
      </ul>
      {editable && !session.cancelled && (
        <>
          <Form method="post">
            <input type="hidden" name="intent" value="inviteFirst" />
            <label>
              {t("sessions.inviteFirst")}{" "}
              <input type="number" name="count" min={0} placeholder={String(defaultInvitations)} />
            </label>{" "}
            <button type="submit">{t("sessions.invite")}</button>
          </Form>
          <Form method="post">
            <input type="hidden" name="intent" value="invite" />
            <select name="personId" aria-label={t("sessions.inviteOne")}>
              {invitable.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>{" "}
            <button type="submit">{t("sessions.inviteOne")}</button>
          </Form>
        </>
      )}
      {canEdit && (
        <>
          <h2>{t("sessions.registered")}</h2>
          <p>{tallyText(tally.registered)}</p>
          {registered.length === 0 && <p>{t("sessions.empty")}</p>}
          <ol>
            {registered.map((r) => (
              <li key={r.personId}>
                {mark(r.side)}
                {r.name} - {t("sessions.count")} {r.count}
                {r.leftOut ? ` - ${t("sessions.leftOut")}` : ""}
                {r.invited ? ` - ${t("sessions.isInvited")}` : ""} - {t("sessions.registeredAt")}{" "}
                <time dateTime={r.createdAt}>{fmt.dateTime(r.createdAt)}</time> {editable && post("remove", r.personId, t("sessions.remove"))}
              </li>
            ))}
          </ol>
          {editable && !session.cancelled && (
            <Form method="post">
              <input type="hidden" name="intent" value="add" />
              <select name="personId" aria-label={t("sessions.add")}>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>{" "}
              <button type="submit">{t("sessions.add")}</button>
            </Form>
          )}
        </>
      )}
      {adherentCounts && (
        <>
          <h2>{t("sessions.counts")}</h2>
          <ul>
            {adherentCounts.map((c) => (
              <li key={c.personId}>
                {c.name}: {c.count}
              </li>
            ))}
          </ul>
        </>
      )}
    </Layout>
  );
}
