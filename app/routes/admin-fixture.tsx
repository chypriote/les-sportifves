import { env } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { FIXTURE_STATUSES } from "../db/schema";
import {
  createFixture,
  getFixture,
  getFixtureTeam,
  listAwayAndUsedFields,
  listOpponents,
  updateFixture,
  type FixtureInput,
} from "../fixtures.server";
import { langFromPath, useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireRight } from "../session.server";
import { useErrorText } from "../action";
import type { Route } from "./+types/admin-fixture";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const fixture = params.id ? await getFixture(env.DB, params.id) : null;
  if (params.id && !fixture) throw new Response("Not found", { status: 404 });
  const team = await getFixtureTeam(env.DB, fixture?.teamId ?? params.teamId!);
  if (!team) throw new Response("Not found", { status: 404 });
  return {
    fixture,
    team,
    opponents: (await listOpponents(env.DB, true)).filter((o) => !o.archived || o.id === fixture?.opponentId),
    fields: await listAwayAndUsedFields(env.DB),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireRight(request, "admin");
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
    // A new Fixture is scheduled and has no score: only the edit form sends them.
    status: params.id ? formText(form, "status") : "scheduled",
    note: params.id ? formText(form, "note") : "",
    ourScore: params.id ? formText(form, "ourScore") : "",
    theirScore: params.id ? formText(form, "theirScore") : "",
  };
  const result = params.id ? await updateFixture(env.DB, params.id, input) : await createFixture(env.DB, params.teamId!, input);
  if ("error" in result && result.error) return { error: result.error };
  const prefix = langFromPath(new URL(request.url).pathname) === "en" ? "/en" : "";
  const fixture = params.id ? await getFixture(env.DB, params.id) : null;
  return redirect(`${prefix}/admin/teams/${fixture?.teamId ?? params.teamId}`);
}

export default function AdminFixture() {
  const t = useT();
  const errorText = useErrorText();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { fixture, team, opponents, fields } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [opponentId, setOpponentId] = useState(fixture?.opponentId ?? opponents[0]?.id ?? "");
  const [fieldId, setFieldId] = useState(fixture?.fieldId ?? fields[0]?.id ?? "");
  const [status, setStatus] = useState<string>(fixture?.status ?? "scheduled");
  const back = `${prefix}/admin/teams/${team.id}`;
  const opponent = opponents.find((o) => o.id === fixture?.opponentId);
  const field = fields.find((f) => f.id === fixture?.fieldId);

  const match = (
    <div className="card">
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
          {t("fixtures.opponent")}
          <select name="opponentId" value={opponentId} onChange={(e) => setOpponentId(e.target.value)}>
            {opponents.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value="">{t("fixtures.newOpponent")}</option>
          </select>
        </label>
        {opponentId === "" && (
          <label>
            {t("fixtures.newOpponentName")} <input name="newOpponent" required />
          </label>
        )}
      </p>
      <fieldset className="segmented" aria-label={t("fixtures.side")}>
        {(["home", "away"] as const).map((side) => (
          <label key={side}>
            <input type="radio" name="side" value={side} defaultChecked={(fixture && !fixture.isHome ? "away" : "home") === side} />
            <span>{t(`fixtures.${side}`)}</span>
          </label>
        ))}
      </fieldset>
      <p>
        <label>
          {t("fixtures.field")}
          <select name="fieldId" value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="">{t("fixtures.newField")}</option>
          </select>
        </label>
        {fieldId === "" && (
          <>
            <label>
              {t("fixtures.newFieldName")} <input name="newFieldName" required />
            </label>
            <label>
              {t("fixtures.newFieldAddress")} <input name="newFieldAddress" required />
            </label>
          </>
        )}
      </p>
    </div>
  );

  const resultCard = fixture && (
    <div className="card">
      <h2>{t("fixtures.result")}</h2>
      <fieldset className="segmented" aria-label={t("fixtures.status")}>
        {FIXTURE_STATUSES.map((s) => (
          <label key={s} className={s}>
            <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} />
            <span>{t(`fixtures.status.${s}`)}</span>
          </label>
        ))}
      </fieldset>
      {status === "postponed" && (
        <p>
          <label>
            {t("fixtures.note")} <input name="note" defaultValue={fixture.note ?? ""} />
          </label>
        </p>
      )}
      <p className="score">
        <strong>{team.name}</strong>
        <input name="ourScore" inputMode="numeric" size={3} defaultValue={fixture.ourScore ?? ""} aria-label={t("fixtures.score")} />
        <span>–</span>
        <input name="theirScore" inputMode="numeric" size={3} defaultValue={fixture.theirScore ?? ""} aria-label={t("fixtures.score")} />
        <strong>{opponent?.name}</strong>
      </p>
    </div>
  );

  return (
    <Layout>
      <p>
        <Link to={back} className="back">
          ‹ {team.name}
        </Link>
      </p>
      <PitchBanner title={fixture ? t("fixtures.editTitle") : t("fixtures.addTitle")} />
      {result?.error && (
        <p role="alert" className="banner-error">
          {errorText(result.error)}
        </p>
      )}
      {fixture && (
        <p className="fixture-summary">
          <strong>{opponent?.name}</strong> · {fmt.date(fixture.date)} · {fixture.kickoff ? fmt.time(fixture.kickoff) : "–"} · {field?.name}{" "}
          <span className={`pill ${fixture.status === "scheduled" ? "" : fixture.status === "postponed" ? "warn" : "danger"}`}>
            {t(`fixtures.status.${fixture.status}`)}
          </span>
        </p>
      )}
      <Form method="post">
        {resultCard}
        {match}
        <p className="form-actions">
          <button type="submit">{t("save")}</button>
          <Link to={back} className="button secondary">
            {t("cancel")}
          </Link>
        </p>
      </Form>
    </Layout>
  );
}
