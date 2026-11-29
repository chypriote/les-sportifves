import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { euros } from "../payments";
import {
  createPersonFromPayment,
  linkPayment,
  listAllPayments,
  paymentFields,
  updatePayment,
} from "../payments.server";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-payments";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  return listAllPayments(env.DB);
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const id = formText(form, "paymentId");
  if (intent === "save") {
    const parsed = paymentFields(form);
    if (parsed.error) return { error: parsed.error };
    return updatePayment(env.DB, id, parsed.value);
  }
  if (intent === "link") return linkPayment(env.DB, id, formText(form, "personId"));
  if (intent === "createPerson") return createPersonFromPayment(env.DB, id);
  throw new Response("Bad request", { status: 400 });
}

export default function AdminPayments() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { payments, people } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const waiting = payments.filter((p) => !p.personId);
  return (
    <Layout>
      <Heading>{t("admin.payments.title")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}

      <h2>{t("payment.waiting")}</h2>
      <ul>
        {waiting.map((p) => (
          <li key={p.id}>
            {p.payerFirstName} {p.payerSurname} ({p.payerEmail}) - {euros(p.amountCents)} € - {fmt.date(p.paidAt)}
            <Form method="post">
              <input type="hidden" name="paymentId" value={p.id} />
              <select name="personId" aria-label={t("payment.person")}>
                {people.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.firstName} {x.surname}
                  </option>
                ))}
              </select>{" "}
              <button type="submit" name="intent" value="link">
                {t("payment.link")}
              </button>{" "}
              <button type="submit" name="intent" value="createPerson">
                {t("payment.createPerson")}
              </button>
            </Form>
          </li>
        ))}
      </ul>

      <h2>{t("admin.payments.all")}</h2>
      <ul>
        {payments.map((p) => (
          <li key={p.id}>
            <Form method="post">
              <input type="hidden" name="intent" value="save" />
              <input type="hidden" name="paymentId" value={p.id} />
              {p.seasonName} -{" "}
              {p.personId ? (
                <Link to={`${prefix}/admin/people/${p.personId}`}>
                  {p.firstName} {p.surname}
                </Link>
              ) : (
                t("payment.waiting")
              )}{" "}
              <label>
                {t("payment.amount")} <input name="amount" defaultValue={euros(p.amountCents)} />
              </label>{" "}
              <label>
                {t("payment.date")} <input type="date" name="paidAt" defaultValue={p.paidAt} />
              </label>{" "}
              <button type="submit">{t("save")}</button>
            </Form>
          </li>
        ))}
      </ul>
    </Layout>
  );
}
