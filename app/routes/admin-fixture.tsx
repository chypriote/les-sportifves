import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { FIXTURE_STATUSES } from "../db/schema";
import {
  createFixture,
  getFixture,
  listAwayAndUsedFields,
  listOpponents,
  updateFixture,
  type FixtureInput,
} from "../fixtures.server";
import { langFromPath, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-fixture";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  const fixture = params.id ? await getFixture(env.DB, params.id) : null;
  if (params.id && !fixture) throw new Response("Not found", { status: 404 });
  return {
    fixture,
    teamId: fixture?.teamId ?? params.teamId,
    opponents: (await listOpponents(env.DB, true)).filter((o) => !o.archived || o.id === fixture?.opponentId),
    fields: await listAwayAndUsedFields(env.DB),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const input: FixtureInput = {
    date: formText(form, "date"),
    kickoff: formText(form, "kickoff"),
    opponentId: formText(form, "opponentId"),
    newOpponent: formText(form, "newOpponent"),
    isHome: formText(form, "side") !== "away",
    fieldId: formText(form, "fieldId"),
    newFieldName: formText(form, "newFieldName"),
    newFieldAddress: formText(form, "newFieldAddress"),
    status: formText(form, "status"),
    note: formText(form, "note"),
    ourScore: formText(form, "ourScore"),
    theirScore: formText(form, "theirScore"),
  };
  const result = params.id ? await updateFixture(env.DB, params.id, input) : await createFixture(env.DB, params.teamId!, input);
  if ("error" in result && result.error) return { error: result.error };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  const fixture = params.id ? await getFixture(env.DB, params.id) : null;
  return redirect(`${prefix}/admin/teams/${fixture?.teamId ?? params.teamId}`);
}

export default function AdminFixture() {
  const t = useT();
  const prefix = useLang() === "en" ? "/en" : "";
  const { fixture, teamId, opponents, fields } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <Layout>
      <p>
        <Link to={`${prefix}/admin/teams/${teamId}`}>{t("teams.title")}</Link>
      </p>
      <Heading>{fixture ? t("fixtures.edit") : t("fixtures.add")}</Heading>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      <Form method="post">
        <p>
          <label>
            {t("fixtures.date")} <input type="date" name="date" defaultValue={fixture?.date} required />
          </label>{" "}
          <label>
            {t("fixtures.kickoff")} <input type="time" name="kickoff" defaultValue={fixture?.kickoff ?? ""} required />
          </label>
        </p>
        <p>
          <label>
            {t("fixtures.opponent")}{" "}
            <select name="opponentId" defaultValue={fixture?.opponentId ?? ""}>
              <option value="">-</option>
              {opponents.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            {t("fixtures.newOpponent")} <input name="newOpponent" />
          </label>
        </p>
        <p>
          <label>
            {t("fixtures.side")}{" "}
            <select name="side" defaultValue={fixture && !fixture.isHome ? "away" : "home"}>
              <option value="home">{t("fixtures.home")}</option>
              <option value="away">{t("fixtures.away")}</option>
            </select>
          </label>
        </p>
        <p>
          <label>
            {t("fixtures.field")}{" "}
            <select name="fieldId" defaultValue={fixture?.fieldId ?? ""}>
              <option value="">-</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            {t("fixtures.newField")} <input name="newFieldName" />
          </label>{" "}
          <label>
            {t("fixtures.newFieldAddress")} <input name="newFieldAddress" />
          </label>
        </p>
        <p>
          <label>
            {t("fixtures.status")}{" "}
            <select name="status" defaultValue={fixture?.status ?? "scheduled"}>
              {FIXTURE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`fixtures.status.${s}`)}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            {t("fixtures.note")} <input name="note" defaultValue={fixture?.note ?? ""} />
          </label>
        </p>
        <p>
          {t("fixtures.score")}{" "}
          <input name="ourScore" inputMode="numeric" size={3} defaultValue={fixture?.ourScore ?? ""} aria-label={t("fixtures.score")} /> -{" "}
          <input name="theirScore" inputMode="numeric" size={3} defaultValue={fixture?.theirScore ?? ""} aria-label={t("fixtures.score")} />
        </p>
        <button type="submit">{t("save")}</button>
      </Form>
    </Layout>
  );
}
