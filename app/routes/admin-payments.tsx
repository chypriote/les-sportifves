import { env } from "cloudflare:workers";
import { Fragment, useState } from "react";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { resolveSeasonId } from "../championnat.server";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { formText } from "../form";
import { useLang, useT } from "../i18n";
import { euros } from "../payments";
import { linkPayment, listAllPayments, listSeasonsWithForms, paymentFields, updatePayment } from "../payments.server";
import { requireAdmin } from "../session.server";
import { currentSeasonId } from "../tournaments.server";
import type { Route } from "./+types/admin-payments";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const requested = new URL(request.url).searchParams.get("season") || (await currentSeasonId(env.DB));
  const seasonId = await resolveSeasonId(env.DB, requested);
  const seasons = await listSeasonsWithForms(env.DB);
  if (!seasonId) return { seasons, seasonId, payments: [], people: [], tournaments: [] };
  return { seasons, seasonId, ...(await listAllPayments(env.DB, seasonId)) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "paymentId");
  if (intent === "save") {
    const parsed = paymentFields(form);
    if (parsed.error) return { error: parsed.error };
    const tournamentId = formText(form, "type") === "tournament" ? formText(form, "tournamentId") : null;
    if (formText(form, "type") === "tournament" && !tournamentId) return { error: "tournament" as const };
    return updatePayment(env.DB, id, { ...parsed.value, personId: formText(form, "personId"), tournamentId });
  }
  if (intent === "link") return linkPayment(env.DB, id, formText(form, "personId"));
  throw new Response("Bad request", { status: 400 });
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function TypeIcon({ tournament, label }: { tournament: boolean; label: string }) {
  return (
    <span className="type-icon" title={label}>
      <svg viewBox="0 0 24 24" width="18" height="18" role="img" aria-label={label} focusable="false">
        {tournament ? (
          <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" {...stroke} />
        ) : (
          <path d="M3 6h18v12H3zM3 10h18M7 15h4" {...stroke} />
        )}
      </svg>
    </span>
  );
}

const kind = (p: { tournamentId: string | null; manualType: string | null }) => (p.manualType !== null ? "manual" : p.tournamentId ? "tournament" : "membership");

export default function AdminPayments() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { seasons, seasonId, payments, people, tournaments } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const waiting = payments.filter((p) => !p.personId);
  const needle = search.trim().toLowerCase();
  const shown = payments.filter((p) => {
    if (!p.personId) return false;
    if (type && type !== kind(p)) return false;
    if (!needle) return true;
    return [p.firstName, p.surname, p.email, p.payerEmail].some((v) => v?.toLowerCase().includes(needle));
  });
  const total = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const plural = (n: number, key: "payment.count" | "payment.toLink") => t(n === 1 ? `${key}.one` : `${key}.other`);
  const personName = (p: { firstName: string | null; surname: string | null }) => `${p.firstName ?? ""} ${p.surname ?? ""}`.trim();

  return (
    <Layout>
      <PitchBanner title={t("admin.payments.title")} />
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}

      <div className="payments-head">
        <Form method="get">
          <label>
            {t("payment.season")}
            <select name="season" value={seasonId ?? ""} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </Form>
        <p className="payments-total">
          <strong>{payments.length}</strong> {plural(payments.length, "payment.count")} · <strong>{euros(total)} €</strong>
        </p>
      </div>

      {waiting.length > 0 && (
        <>
          <p className="status-bar warn">
            {waiting.length} {plural(waiting.length, "payment.toLink")}
          </p>
          <div className="to-handle">
            {waiting.map((p) => (
              <Form method="post" key={p.id}>
                <input type="hidden" name="intent" value="link" />
                <input type="hidden" name="paymentId" value={p.id} />
                <span className="to-handle-payer">
                  <strong>
                    {p.payerFirstName} {p.payerSurname}
                  </strong>
                  <span>{p.payerEmail}</span>
                </span>
                <TypeIcon tournament={Boolean(p.tournamentId)} label={t(p.tournamentId ? "payment.type.tournament" : "payment.type.membership")} />
                <span>
                  {p.priceName && <small className="payments-sub">{p.priceName}</small>}
                  {euros(p.amountCents)} €
                </span>
                <select name="personId" aria-label={t("payment.person")} defaultValue={p.suggestedPersonId ?? ""}>
                  <option value="" disabled />
                  {people.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.firstName} {x.surname}
                      {x.id === p.suggestedPersonId ? ` (${t("payment.suggestion")})` : ""}
                    </option>
                  ))}
                </select>
                <button type="submit">{t("payment.associate")}</button>
              </Form>
            ))}
          </div>
        </>
      )}

      <div className="tool-line">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("payment.search")} aria-label={t("payment.search")} />
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("payment.type")}>
          <option value="">{t("payment.type.all")}</option>
          <option value="membership">{t("payment.type.membership")}</option>
          <option value="tournament">{t("payment.type.tournament")}</option>
          <option value="manual">{t("payment.type.manual")}</option>
        </select>
      </div>

      {shown.length === 0 ? (
        <p>{t("payment.none")}</p>
      ) : (
        <table className="payments-table">
          <thead>
            <tr>
              <th>{t("payment.date")}</th>
              <th>{t("payment.person")}</th>
              <th>{t("payment.type")}</th>
              <th>{t("payment.amount")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <Fragment key={p.id}>
                <tr>
                  <td>{fmt.date(p.paidAt)}</td>
                  <td>
                    <Link to={`${prefix}/admin/people/${p.personId}`}>{personName(p)}</Link>
                    {p.tournamentDate && <small className="payments-sub">{fmt.date(p.tournamentDate)}</small>}
                  </td>
                  <td>
                    {p.manualType !== null ? (
                      <>
                        {p.manualType} <span className="pill neutral">{t("payment.manual")}</span>
                      </>
                    ) : (
                      <TypeIcon tournament={Boolean(p.tournamentId)} label={t(p.tournamentId ? "payment.type.tournament" : "payment.type.membership")} />
                    )}
                  </td>
                  <td>
                    {p.priceName && <small className="payments-sub">{p.priceName}</small>}
                    {euros(p.amountCents)} €
                  </td>
                  <td>
                    {p.manualType === null && (
                      <button type="button" className="secondary icon-button" aria-label={t("payment.edit")} title={t("payment.edit")} onClick={() => setEditing(p.id)}>
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" {...stroke}>
                          <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
                        </svg>
                      </button>
                    )}
                  </td>
                </tr>
                {editing === p.id && (
                  <tr className="edit-row">
                    <td colSpan={5}>
                      <EditForm payment={p} people={people} tournaments={tournaments} onClose={() => setEditing(null)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </Layout>
  );
}

function EditForm({
  payment,
  people,
  tournaments,
  onClose,
}: {
  payment: { id: string; personId: string | null; tournamentId: string | null; amountCents: number; paidAt: string };
  people: { id: string; firstName: string; surname: string }[];
  tournaments: { id: string; date: string }[];
  onClose: () => void;
}) {
  const t = useT();
  const fmt = useDates();
  const [type, setType] = useState(payment.tournamentId ? "tournament" : "membership");
  return (
    <Form method="post" className="edit-under-row" onSubmit={onClose}>
      <input type="hidden" name="intent" value="save" />
      <input type="hidden" name="paymentId" value={payment.id} />
      <label>
        {t("payment.person")}
        <select name="personId" defaultValue={payment.personId ?? ""}>
          {people.map((x) => (
            <option key={x.id} value={x.id}>
              {x.firstName} {x.surname}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("payment.type")}
        <select name="type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="membership">{t("payment.type.membership")}</option>
          <option value="tournament">{t("payment.type.tournament")}</option>
        </select>
      </label>
      <label>
        {t("payment.amount")}
        <input name="amount" defaultValue={euros(payment.amountCents)} />
      </label>
      <label>
        {t("payment.date")}
        <input type="date" name="paidAt" defaultValue={payment.paidAt} />
      </label>
      {type === "tournament" && (
        <label>
          {t("payment.tournamentPick")}
          <select name="tournamentId" defaultValue={payment.tournamentId ?? ""}>
            <option value="" disabled />
            {tournaments.map((x) => (
              <option key={x.id} value={x.id}>
                {fmt.date(x.date)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="form-actions edit-buttons">
        <button type="submit">{t("save")}</button>
        <button type="button" className="secondary" onClick={onClose}>
          {t("payment.cancel")}
        </button>
      </div>
    </Form>
  );
}
