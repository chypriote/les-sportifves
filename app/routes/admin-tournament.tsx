import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { useT } from "../i18n";
import { euros } from "../payments";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import { addParticipant, getTournamentPage, importParticipations, removeParticipation } from "../tournaments.server";
import type { Route } from "./+types/admin-tournament";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const page = await getTournamentPage(env.DB, params.id);
  if (!page) throw new Response("Not found", { status: 404 });
  return page;
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "add") return addParticipant(env.DB, params.id, formText(form, "personId"));
  if (intent === "remove") return removeParticipation(env.DB, formText(form, "participationId"));
  if (intent === "import") {
    const client = helloAssoClientFromEnv(env);
    if (!client) return { error: "helloassoNotConfigured" as const };
    try {
      return await importParticipations(env.DB, client, params.id);
    } catch {
      return { error: "helloassoFailed" as const };
    }
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminTournament() {
  const t = useT();
  const { tournament, participants, people } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>
        {t("tournament.title")} {tournament.date}
      </Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("tournament.importDone")}: {result.created} / {result.guests} / {result.skipped} / {result.ambiguous}
        </p>
      )}
      <Form method="post">
        <button type="submit" name="intent" value="import">
          {t("import.run")}
        </button>
      </Form>
      <h2>{t("tournament.participations")}</h2>
      <ul>
        {participants.map((p) => (
          <li key={p.id}>
            {p.firstName} {p.surname} ({p.email})
            {p.amountCents !== null && ` - ${euros(p.amountCents)} € - ${p.paidAt}`}
            <Form method="post">
              <input type="hidden" name="participationId" value={p.id} />
              <button type="submit" name="intent" value="remove">
                {t("tournament.remove")}
              </button>
            </Form>
          </li>
        ))}
      </ul>
      <Form method="post">
        <select name="personId" aria-label={t("payment.person")}>
          {people.map((x) => (
            <option key={x.id} value={x.id}>
              {x.firstName} {x.surname}
            </option>
          ))}
        </select>{" "}
        <button type="submit" name="intent" value="add">
          {t("tournament.add")}
        </button>
      </Form>
    </Layout>
  );
}
