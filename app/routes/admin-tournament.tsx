import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { helloAssoClientFromEnv } from "../helloasso.server";
import { useDates } from "../dates";
import { useT } from "../i18n";
import { consoleMailer } from "../mail.server";
import { euros } from "../payments";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import { assignToTeam, createTeam, deleteTeam } from "../sunday-teams.server";
import { addParticipant, getTournamentPage, importParticipations, removeParticipation } from "../tournaments.server";
import { getWaitList, importWaitList, inviteFromWaitList, removeFromWaitList } from "../wait-list.server";
import { invitationMail } from "../wait-list";
import type { Route } from "./+types/admin-tournament";

function formUrl(slug: string | null) {
  return env.HELLOASSO_ORGANIZATION && slug ? `https://www.helloasso.com/associations/${env.HELLOASSO_ORGANIZATION}/evenements/${slug}` : null;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const page = await getTournamentPage(env.DB, params.id);
  const waitList = await getWaitList(env.DB, params.id);
  if (!page || !waitList) throw new Response("Not found", { status: 404 });
  const count = Math.max(0, Number.parseInt(new URL(request.url).searchParams.get("count") ?? "", 10) || 0);
  const link = formUrl(page.tournament.paymentFormSlug);
  return {
    ...page,
    waitList: { ...waitList, proposed: waitList.waiting.slice(0, count).map((e) => e.id) },
    invitationText: link ? invitationMail(page.tournament.date, link).text : null,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "add") return addParticipant(env.DB, params.id, formText(form, "personId"));
  if (intent === "remove") return removeParticipation(env.DB, formText(form, "participationId"));
  if (intent === "invite") {
    const link = formUrl((await getTournamentPage(env.DB, params.id))?.tournament.paymentFormSlug ?? null);
    if (!link) return { error: "formSlug" as const };
    return inviteFromWaitList(env.DB, consoleMailer, params.id, form.getAll("entryId").map(String), link);
  }
  if (intent === "removeWaiting") return removeFromWaitList(env.DB, formText(form, "entryId"));
  if (intent === "createTeam") return createTeam(env.DB, params.id, formText(form, "name"));
  if (intent === "deleteTeam") return deleteTeam(env.DB, formText(form, "teamId"));
  if (intent === "assign") return assignToTeam(env.DB, formText(form, "participationId"), formText(form, "teamId") || null);
  if (intent === "import") {
    const client = helloAssoClientFromEnv(env);
    if (!client) return { error: "helloassoNotConfigured" as const };
    try {
      const paid = await importParticipations(env.DB, client, params.id);
      if ("error" in paid) return paid;
      const waiting = await importWaitList(env.DB, client, params.id);
      return "error" in waiting ? waiting : { ...paid, ...waiting };
    } catch {
      return { error: "helloassoFailed" as const };
    }
  }
  throw new Response("Bad request", { status: 400 });
}

export default function AdminTournament() {
  const t = useT();
  const fmt = useDates();
  const { tournament, participants, teams, people, waitList, invitationText } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <Heading>
        {t("tournament.title")} {fmt.date(tournament.date)}
      </Heading>
      {result && "error" in result && result.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {result && "created" in result && (
        <p role="status">
          {t("tournament.importDone")}: {result.created} / {result.guests} / {result.skipped} / {result.ambiguous}
        </p>
      )}
      {result && "waiting" in result && (
        <p role="status">
          {t("waitList.importDone")}: {result.waiting} / {result.known} / {result.women} / {result.ambiguous}
        </p>
      )}
      {result && "invited" in result && (
        <p role="status">
          {t("waitList.inviteDone")}: {result.invited} / {result.noEmail}
        </p>
      )}
      <Form method="post">
        <button type="submit" name="intent" value="import">
          {t("import.run")}
        </button>
      </Form>
      <h2>{t("team.title")}</h2>
      <ul>
        {teams.map((x) => (
          <li key={x.id}>
            {x.name}
            <Form method="post">
              <input type="hidden" name="teamId" value={x.id} />
              <button type="submit" name="intent" value="deleteTeam">
                {t("team.delete")}
              </button>
            </Form>
          </li>
        ))}
      </ul>
      <Form method="post">
        <input name="name" aria-label={t("team.name")} required />{" "}
        <button type="submit" name="intent" value="createTeam">
          {t("team.create")}
        </button>
      </Form>
      <h2>{t("tournament.participations")}</h2>
      <ul>
        {participants.map((p) => (
          <li key={p.id}>
            {p.firstName} {p.surname} ({p.email})
            {p.amountCents !== null && ` - ${euros(p.amountCents)} € - ${p.paidAt ? fmt.date(p.paidAt) : ""}`}
            <Form method="post">
              <input type="hidden" name="participationId" value={p.id} />
              <select name="teamId" aria-label={t("team.title")} defaultValue={p.teamId ?? ""}>
                <option value="">{t("team.none")}</option>
                {teams.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>{" "}
              <button type="submit" name="intent" value="assign">
                {t("team.assign")}
              </button>{" "}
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
      <h2>{t("waitList.title")}</h2>
      <Form method="get">
        <label>
          {t("waitList.count")} <input type="number" name="count" min="0" />
        </label>{" "}
        <button type="submit">{t("waitList.propose")}</button>
      </Form>
      <Form method="post">
        <ul>
          {waitList.waiting.map((e) => (
            <li key={e.id}>
              <label>
                <input type="checkbox" name="entryId" value={e.id} defaultChecked={waitList.proposed.includes(e.id)} /> {e.firstName} {e.surname} ({e.email}) - {fmt.date(e.registeredAt)} - {e.sundays} {t("waitList.sundays")}
                {e.carriedOver && ` - ${t("waitList.carriedOver")}`}
              </label>
            </li>
          ))}
        </ul>
        <button type="submit" name="intent" value="invite">
          {t("waitList.invite")}
        </button>
      </Form>
      <h3>{t("waitList.invited")}</h3>
      <ul>
        {waitList.invited.map((e) => (
          <li key={e.id}>
            {e.firstName} {e.surname} ({e.email})
            <Form method="post">
              <input type="hidden" name="entryId" value={e.id} />
              <button type="submit" name="intent" value="removeWaiting">
                {t("tournament.remove")}
              </button>
            </Form>
          </li>
        ))}
      </ul>
      {invitationText && (
        <>
          <h3>{t("waitList.copyTitle")}</h3>
          <textarea readOnly rows={8} cols={60} value={invitationText} />
          <button type="button" onClick={() => navigator.clipboard.writeText(invitationText)}>
            {t("waitList.copy")}
          </button>
        </>
      )}
    </Layout>
  );
}
