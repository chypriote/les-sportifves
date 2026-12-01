import { env } from "cloudflare:workers";
import { useEffect, useState } from "react";
import { Form, Link, useActionData, useFetcher, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { PLAYER_LEVELS, REGULARITIES } from "../memberships";
import { Layout } from "../components/Layout";
import { PersonFields } from "../components/PersonFields";
import { RoleIcons } from "../components/RoleIcons";
import { listCertificates, uploadCertificate, uploadPhoto } from "../documents.server";
import { formText } from "../form";
import { addNote, deleteNote, editNote, listNotes } from "../notes.server";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import {
  addMembership,
  getPersonPage,
  getPersonStatus,
  membershipAnswers,
  membershipFields,
  parsePersonForm,
  setAdmin,
  updateMembership,
  updatePerson,
} from "../people.server";
import { listOwnLicences } from "../licences.server";
import { euros } from "../payments";
import { addManualPayment, deletePayment, manualPaymentFields, paymentsOfPerson, proRataFor, updateManualPayment } from "../payments.server";
import { setSessionLead } from "../sessions.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-person";
import { today } from "../seasons.server";
import { dispatch, type NoError, useErrorText } from "../action";

const uploadedFile = (form: FormData, name: string) => {
  const value = form.get(name);
  return value instanceof File ? value : new File([], "");
};

export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireRight(request, "admin");
  const page = await getPersonPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return {
    ...page,
    notes: await listNotes(env.DB, actor.personId, params.id),
    proRata: await proRataFor(env.DB, params.id),
    certificates: await listCertificates(env.DB, params.id),
    licences: await listOwnLicences(env.DB, params.id),
    payments: await paymentsOfPerson(env.DB, params.id),
    status: await getPersonStatus(env.DB, page.person, today()),
    isSelf: actor.personId === params.id,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const actor = await requireRight(request, "admin");
  const form = await request.formData();
  const text = (name: string) => formText(form, name);
  return dispatch(form, {
    addNote: () => addNote(env.DB, actor.personId, params.id, text("body")),
    editNote: () => editNote(env.DB, actor.personId, text("noteId"), text("body")),
    deleteNote: () => deleteNote(env.DB, actor.personId, text("noteId")),
    uploadPhoto: () => uploadPhoto(env.DB, env.FILES, "admin", params.id, uploadedFile(form, "file")),
    uploadCertificate: () =>
      uploadCertificate(env.DB, env.FILES, "admin", { personId: params.id, seasonId: text("seasonId"), validUntil: text("validUntil"), file: uploadedFile(form, "file") }),
    save: async () => {
      const parsed = parsePersonForm(form);
      if (parsed.error) return { error: parsed.error };
      return updatePerson(env.DB, params.id, parsed.value);
    },
    setAdmin: async () => {
      // An Admin cannot remove their own Admin role.
      if (actor.personId === params.id) throw new Response(null, { status: 403 });
      await setAdmin(env.DB, params.id, form.get("isAdmin") === "on");
      return {} as NoError;
    },
    addMembership: () => addMembership(env.DB, { personId: params.id, seasonId: text("seasonId"), teamPreference: membershipFields(form).teamPreference }),
    updateMembership: async () => {
      const answers = membershipAnswers(form);
      if (answers.error) return { error: answers.error };
      return updateMembership(env.DB, text("membershipId"), { ...membershipFields(form), ...answers.value });
    },
    addPayment: async () => {
      const parsed = manualPaymentFields(form);
      if (parsed.error) return { error: parsed.error };
      return addManualPayment(env.DB, { ...parsed.value, personId: params.id });
    },
    editPayment: async () => {
      const paymentId = text("paymentId");
      const parsed = manualPaymentFields(form);
      const result = parsed.error ? { error: parsed.error } : await updateManualPayment(env.DB, paymentId, parsed.value, params.id);
      if (!result.error) return {} as NoError;
      // The typed values go back to the form.
      const values = { seasonId: text("seasonId"), paidAt: text("paidAt"), amount: text("amount"), type: text("type") };
      return { error: result.error, paymentId, values };
    },
    deletePayment: () => deletePayment(env.DB, text("paymentId"), params.id),
    setSessionLead: () => setSessionLead(env.DB, params.id, text("seasonId"), form.get("isLead") === "on", today()),
  });
}

type Data = ReturnType<typeof useLoaderData<typeof loader>>;

// The current Season is open, the past ones are folded.
function bySeason<T extends { seasonId: string }>(rows: T[], seasons: Data["seasons"]) {
  return [...seasons]
    .reverse()
    .map((season) => ({ season, rows: rows.filter((r) => r.seasonId === season.id) }))
    .filter((group) => group.rows.length > 0);
}

function Switch({ intent, name, checked, label, fields }: { intent: string; name: string; checked: boolean; label: string; fields?: Record<string, string> }) {
  return (
    <Form method="post" className="switch-line">
      <input type="hidden" name="intent" value={intent} />
      {Object.entries(fields ?? {}).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <label>
        <input type="checkbox" role="switch" className="switch" name={name} defaultChecked={checked} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
        {label}
      </label>
    </Form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="definition-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function NoteItem({ note }: { note: Data["notes"][number] }) {
  const t = useT();
  const fmt = useDates();
  const [mode, setMode] = useState<"view" | "edit" | "confirm">("view");
  return (
    <li className="admin-note">
      <p className="note-meta">
        <strong>{note.authorName}</strong> · {fmt.date(note.createdAt)}
        {note.canEdit && mode === "view" && (
          <span className="note-actions">
            <button type="button" className="secondary icon-button" aria-label={t("notes.edit")} onClick={() => setMode("edit")}>
              ✎
            </button>
            <button type="button" className="secondary icon-button danger" aria-label={t("notes.delete")} onClick={() => setMode("confirm")}>
              ×
            </button>
          </span>
        )}
      </p>
      {mode === "edit" ? (
        <Form method="post" onSubmit={() => setMode("view")}>
          <input type="hidden" name="intent" value="editNote" />
          <input type="hidden" name="noteId" value={note.id} />
          <textarea name="body" defaultValue={note.body} required />
          <div className="form-actions buttons">
            <button type="submit">{t("save")}</button>
            <button type="button" className="secondary" onClick={() => setMode("view")}>
              {t("person.cancel")}
            </button>
          </div>
        </Form>
      ) : (
        <p className="note-body">{note.body}</p>
      )}
      {mode === "confirm" && (
        <Form method="post" className="confirm-step" onSubmit={() => setMode("view")}>
          <input type="hidden" name="intent" value="deleteNote" />
          <input type="hidden" name="noteId" value={note.id} />
          <span>{t("notes.confirmDelete")}</span>
          <button type="submit" className="danger-fill">
            {t("notes.confirmYes")}
          </button>
          <button type="button" className="secondary" onClick={() => setMode("view")}>
            {t("person.cancel")}
          </button>
        </Form>
      )}
    </li>
  );
}

type RefusedEdit = { error: string; values: { seasonId: string; paidAt: string; amount: string; type: string } };

// The field that each error is about.
const ERROR_FIELD: Record<string, string> = { season: "seasonId", date: "paidAt", amount: "amount", type: "type" };

function ManualPaymentFields({ seasons, payment, refused }: { seasons: Data["seasons"]; payment?: Data["payments"][number]; refused?: RefusedEdit }) {
  const t = useT();
  const typed = refused?.values;
  const bad = (name: string) => (refused && ERROR_FIELD[refused.error] === name ? { "aria-invalid": true as const } : {});
  return (
    <>
      <label>
        {t("membership.season")}{" "}
        <select name="seasonId" defaultValue={typed?.seasonId ?? payment?.seasonId ?? seasons.find((s) => s.isCurrent)?.id} {...bad("seasonId")}>
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("payment.date")} <input type="date" name="paidAt" defaultValue={typed?.paidAt ?? payment?.paidAt} required {...bad("paidAt")} />
      </label>
      <label>
        {t("payment.amount")} <input name="amount" inputMode="decimal" defaultValue={typed?.amount ?? (payment ? euros(payment.amountCents) : "")} required {...bad("amount")} />
      </label>
      <label>
        {t("payment.manualType")} <input name="type" defaultValue={typed?.type ?? payment?.manualType ?? ""} required {...bad("type")} />
      </label>
    </>
  );
}

// refused: the edit of this Payment that the server just refused. Its form stays open until the Admin sends it again or cancels.
function PaymentItem({ payment, seasons, refused }: { payment: Data["payments"][number]; seasons: Data["seasons"]; refused?: RefusedEdit }) {
  const t = useT();
  const fmt = useDates();
  const [mode, setMode] = useState<"view" | "edit" | "confirm">("view");
  const [closed, setClosed] = useState<RefusedEdit>();
  const reopened = refused !== undefined && refused !== closed;
  const closeEdit = () => {
    setMode("view");
    setClosed(refused);
  };
  const manual = payment.manualType !== null;
  return (
    <li>
      <div className="payment-line">
        <span>
          {manual ? payment.manualType : payment.tournamentDate ? `${t("payment.tournament")} ${fmt.date(payment.tournamentDate)}` : t("payment.membership")}
          {manual && <span className="pill neutral">{t("payment.manual")}</span>}
          {payment.unconfirmed && <span className="pill neutral">{t("payment.unconfirmed")}</span>}
        </span>
        <span className="mute">{fmt.date(payment.paidAt)}</span>
        <strong>
          {payment.priceName && <small className="payments-sub">{payment.priceName}</small>}
          {euros(payment.amountCents)} €
        </strong>
        {manual && mode === "view" && !reopened && (
          <span className="note-actions">
            <button type="button" className="secondary icon-button" aria-label={t("payment.edit")} onClick={() => setMode("edit")}>
              ✎
            </button>
            <button type="button" className="secondary icon-button danger" aria-label={t("payment.delete")} onClick={() => setMode("confirm")}>
              ×
            </button>
          </span>
        )}
      </div>
      {(mode === "edit" || reopened) && (
        <Form method="post" onSubmit={closeEdit}>
          <input type="hidden" name="intent" value="editPayment" />
          <input type="hidden" name="paymentId" value={payment.id} />
          <ManualPaymentFields seasons={seasons} payment={payment} refused={reopened ? refused : undefined} />
          <div className="form-actions buttons">
            <button type="submit">{t("save")}</button>
            <button type="button" className="secondary" onClick={closeEdit}>
              {t("person.cancel")}
            </button>
          </div>
        </Form>
      )}
      {mode === "confirm" && (
        <Form method="post" className="confirm-step" onSubmit={() => setMode("view")}>
          <input type="hidden" name="intent" value="deletePayment" />
          <input type="hidden" name="paymentId" value={payment.id} />
          <span>{t("payment.confirmDelete")}</span>
          <button type="submit" className="danger-fill">
            {t("notes.confirmYes")}
          </button>
          <button type="button" className="secondary" onClick={() => setMode("view")}>
            {t("person.cancel")}
          </button>
        </Form>
      )}
    </li>
  );
}

function InfoCard({ person, editing, setEditing }: { person: Data["person"]; editing: boolean; setEditing: (value: boolean) => void }) {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const save = useFetcher<typeof action>();
  useEffect(() => {
    if (save.state === "idle" && save.data && !save.data.error) setEditing(false);
  }, [save.state, save.data, setEditing]);
  return (
    <section className="card">
      <h2>{t("person.info")}</h2>
      {editing ? (
        <save.Form method="post">
          {save.data?.error && (
            <p role="alert" className="banner">
              {errorText(save.data.error)}
            </p>
          )}
          <input type="hidden" name="intent" value="save" />
          <PersonFields values={person} />
          <div className="form-actions buttons">
            <button type="submit">{t("save")}</button>
            <button type="button" className="secondary" onClick={() => setEditing(false)}>
              {t("person.cancel")}
            </button>
          </div>
        </save.Form>
      ) : (
        <dl className="definition-rows">
          <Row label={t("person.firstName")}>{person.firstName}</Row>
          <Row label={t("person.surname")}>{person.surname}</Row>
          <Row label={t("person.email")}>{person.email ?? "-"}</Row>
          <Row label={t("person.phone")}>{person.phone ?? "-"}</Row>
          <Row label={t("person.gender")}>{person.gender ? t(`gender.${person.gender}`) : "-"}</Row>
          <Row label={t("person.birthDate")}>{person.birthDate ? fmt.date(person.birthDate) : "-"}</Row>
          <Row label={t("person.payerEmails")}>{person.payerEmails.join(", ") || "-"}</Row>
        </dl>
      )}
    </section>
  );
}

export default function AdminPerson() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { person, memberships, seasons, notes, proRata, certificates, licences, payments, status, isSelf } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const photo = useFetcher<typeof action>();
  const [editing, setEditing] = useState(false);
  const refusedEdit = result && "paymentId" in result ? result : undefined;
  const seasonSelect = (
    <select name="seasonId" defaultValue={seasons.find((s) => s.isCurrent)?.id}>
      {seasons.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
  const accordion = (season: { id: string; name: string; isCurrent: boolean }, count: string, children: React.ReactNode) => (
    <details key={season.id} open={season.isCurrent}>
      <summary>
        <span>{season.name}</span>
        <span className="count">{count}</span>
      </summary>
      {children}
    </details>
  );
  return (
    <Layout>
      <Link className="back-link" to={`${prefix}/admin/people`}>
        ‹ {t("person.back")}
      </Link>
      {result?.error && (
        <p role="alert" className="banner">
          {errorText(result.error)}
        </p>
      )}

      <section className="card header-card">
        {person.photoKey ? <img className="avatar" src={`/person-files/photo/${person.id}`} alt="" /> : <span className="avatar">{person.firstName[0]}{person.surname[0]}</span>}
        <div>
          <div className="name-line">
            <Heading>
              {person.firstName} {person.surname}
            </Heading>
            <RoleIcons isAdmin={person.isAdmin} isCaptain={status.isCaptain} isFormer={status.isFormer} />
          </div>
          <p className="mute">{person.email ?? "-"}</p>
          <p className="mute">{status.teams.length ? status.teams.join(", ") : t("person.noTeam")}</p>
        </div>
        {!editing && (
          <button type="button" className="secondary" onClick={() => setEditing(true)}>
            {t("person.edit")}
          </button>
        )}
      </section>

      <div className="detail-columns">
        <div className="detail-column">
          <InfoCard person={person} editing={editing} setEditing={setEditing} />
          <section className="card">
            <h2>{t("docs.title")}</h2>
            <ul className="document-rows">
              <li>
                <span>{t("docs.photo")}</span>
                <span className="mute">{person.photoKey ? <a href={`/person-files/photo/${person.id}`}>{t("docs.open")}</a> : t("docs.noPhoto")}</span>
                <photo.Form method="post" encType="multipart/form-data">
                  <input type="hidden" name="intent" value="uploadPhoto" />
                  <label className="button secondary">
                    {t("docs.photoReplace")}
                    <input type="file" name="file" accept="image/*" className="sr-only" onChange={(e) => photo.submit(e.currentTarget.form)} />
                  </label>
                </photo.Form>
              </li>
              {certificates.map((c) => (
                <li key={c.id}>
                  <span>
                    {t("docs.certificate")} {c.seasonName}
                  </span>
                  <span className="mute">
                    <a href={`/person-files/certificate/${c.id}`}>{t("docs.open")}</a> · {t("docs.validUntil")} {fmt.date(c.validUntil)}
                  </span>
                </li>
              ))}
              <li>
                <span>{t("docs.licence")}</span>
                <span className="mute">{licences.length ? licences.map((l) => l.number).join(", ") : t("docs.noLicence")}</span>
              </li>
            </ul>
            <details>
              <summary>{t("docs.certificateAdd")}</summary>
              <Form method="post" encType="multipart/form-data">
                <input type="hidden" name="intent" value="uploadCertificate" />
                <label>
                  {t("membership.season")} {seasonSelect}
                </label>
                <label>
                  {t("docs.validUntil")} <input type="date" name="validUntil" required />
                </label>
                <label>
                  {t("docs.certificateFile")} <input type="file" name="file" accept="image/*,application/pdf" required />
                </label>
                <div className="form-actions buttons">
                  <button type="submit">{t("docs.upload")}</button>
                </div>
              </Form>
            </details>
          </section>
          {editing && !isSelf && (
            <section className="card">
              <h2>{t("admin.role")}</h2>
              <Switch intent="setAdmin" name="isAdmin" checked={person.isAdmin} label={t("admin.role")} />
            </section>
          )}
        </div>

        <div className="detail-column">
          <section className="card">
            <h2>{t("membership.title")}</h2>
            {memberships.length === 0 && <p className="mute">{t("membership.none")}</p>}
            {bySeason(memberships, seasons).map((group) =>
              accordion(
                group.season,
                "",
                group.rows.map((m) => (
                  <div key={m.id} className="membership">
                    {editing ? (
                      <>
                      <Form method="post">
                        <input type="hidden" name="intent" value="updateMembership" />
                        <input type="hidden" name="membershipId" value={m.id} />
                        <label>
                          {t("membership.teamPreference")} <input name="teamPreference" defaultValue={m.teamPreference ?? ""} />
                        </label>
                        <label>
                          {t("membership.endDate")} <input type="date" name="endDate" defaultValue={m.endDate ?? ""} />
                        </label>
                        <label>
                          {t("membership.playerLevel")}{" "}
                          <select name="playerLevel" defaultValue={m.playerLevel ?? ""}>
                            <option value="">{t("membership.noAnswer")}</option>
                            {PLAYER_LEVELS.map((l) => (
                              <option key={l} value={l}>
                                {t(`playerLevel.${l}`)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {t("membership.regularity")}{" "}
                          <select name="regularity" defaultValue={m.regularity ?? ""}>
                            <option value="">{t("membership.noAnswer")}</option>
                            {REGULARITIES.map((r) => (
                              <option key={r} value={r}>
                                {t(`regularity.${r}.answer`)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <fieldset className="chips">
                          <legend>{t("membership.formats")}</legend>
                          <label className="chip">
                            <input type="checkbox" name="formats" value="five" defaultChecked={m.fiveASide} /> {t("teams.five")}
                          </label>
                          <label className="chip">
                            <input type="checkbox" name="formats" value="seven" defaultChecked={m.sevenASide} /> {t("teams.seven")}
                          </label>
                        </fieldset>
                        <div className="form-actions buttons">
                          <button type="submit">{t("save")}</button>
                        </div>
                      </Form>
                      </>
                    ) : (
                    <dl className="definition-rows">
                      <Row label={t("membership.teamPreference")}>{m.teamPreference || "-"}</Row>
                      <Row label={t("membership.endDate")}>{m.endDate ? fmt.date(m.endDate) : "-"}</Row>
                      <Row label={t("membership.playerLevel")}>{m.playerLevel ? t(`playerLevel.${m.playerLevel}`) : "-"}</Row>
                      <Row label={t("membership.regularity")}>{m.regularity ? t(`regularity.${m.regularity}.answer`) : "-"}</Row>
                      <Row label={t("membership.formats")}>{[m.fiveASide && t("teams.five"), m.sevenASide && t("teams.seven")].filter(Boolean).join(", ") || "-"}</Row>
                    </dl>
                    )}
                    {m.endDate && proRata[m.seasonId] !== undefined && (
                      <p className="mute">
                        {t("payment.proRata")}: {euros(proRata[m.seasonId])} €
                      </p>
                    )}
                    {editing && (
                      <Switch intent="setSessionLead" name="isLead" checked={m.isSessionLead} label={t("sessions.lead")} fields={{ seasonId: m.seasonId }} />
                    )}
                  </div>
                )),
              ),
            )}
            {editing && (
            <details>
              <summary>{t("membership.add")}</summary>
              <Form method="post">
                <input type="hidden" name="intent" value="addMembership" />
                <label>
                  {t("membership.season")} {seasonSelect}
                </label>
                <label>
                  {t("membership.teamPreference")} <input name="teamPreference" />
                </label>
                <div className="form-actions buttons">
                  <button type="submit">{t("membership.add")}</button>
                </div>
              </Form>
            </details>
            )}
          </section>

          <section className="card">
            <h2>{t("payment.title")}</h2>
            {payments.length === 0 && <p className="mute">{t("payment.none")}</p>}
            {bySeason(payments, seasons).map((group) =>
              accordion(
                group.season,
                String(group.rows.length),
                <ul className="payment-rows">
                  {group.rows.map((p) => (
                    <PaymentItem key={p.id} payment={p} seasons={seasons} refused={refusedEdit?.paymentId === p.id ? refusedEdit : undefined} />
                  ))}
                </ul>,
              ),
            )}
            <details>
              <summary>{t("payment.manualAdd")}</summary>
              <Form method="post">
                <input type="hidden" name="intent" value="addPayment" />
                <ManualPaymentFields seasons={seasons} />
                <div className="form-actions buttons">
                  <button type="submit">{t("payment.manualAdd")}</button>
                </div>
              </Form>
            </details>
          </section>
        </div>
      </div>

      <section className="card">
        <h2>{t("notes.title")}</h2>
        <ul className="notes">
          {notes.map((n) => (
            <NoteItem key={n.id} note={n} />
          ))}
        </ul>
        <Form method="post">
          <input type="hidden" name="intent" value="addNote" />
          <label>
            {t("notes.add")} <textarea name="body" required />
          </label>
          <div className="form-actions buttons">
            <button type="submit">{t("notes.add")}</button>
          </div>
        </Form>
      </section>
    </Layout>
  );
}
