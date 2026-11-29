import { env } from "cloudflare:workers";
import { Form, useActionData, useLoaderData } from "react-router";
import { slotKey } from "../championnat";
import { addChange, addSlot, generateFixtures, getAdminPlan, removeChange, removeSlot, resolveSeasonId, savePlan } from "../championnat.server";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { useT } from "../i18n";
import { formText } from "../people.server";
import { requireAdmin } from "../session.server";
import type { Route } from "./+types/admin-championnat";

export async function loader({ request }: Route.LoaderArgs) {
  await requireAdmin(request);
  const seasonId = await resolveSeasonId(env.DB, new URL(request.url).searchParams.get("season"));
  return { plan: seasonId ? await getAdminPlan(env.DB, seasonId) : null };
}

export async function action({ request }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const seasonId = await resolveSeasonId(env.DB, formText(form, "seasonId"));
  if (!seasonId) throw new Response("Bad request", { status: 400 });
  const intent = formText(form, "intent");
  if (intent === "dates") return savePlan(env.DB, seasonId, formText(form, "firstDate"), formText(form, "lastDate"));
  if (intent === "addSlot") return addSlot(env.DB, seasonId, formText(form, "fieldId"), formText(form, "startTime"));
  if (intent === "removeSlot") return removeSlot(env.DB, seasonId, formText(form, "id"));
  if (intent === "addChange") {
    return addChange(env.DB, seasonId, {
      date: formText(form, "date"),
      kind: formText(form, "kind"),
      slotId: formText(form, "slotId"),
      fieldId: formText(form, "fieldId"),
      startTime: formText(form, "startTime"),
    });
  }
  if (intent === "removeChange") return removeChange(env.DB, seasonId, formText(form, "id"));
  if (intent === "generate") return generateFixtures(env.DB, seasonId);
  throw new Response("Bad request", { status: 400 });
}

export default function AdminChampionnat() {
  const t = useT();
  const { plan } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  if (!plan) return <Layout><Heading>{t("admin.championnat.title")}</Heading></Layout>;
  const fieldName = (id: string | null) => (id ? (plan.fieldNames[id] ?? id) : "");
  const teamName = (id: string) => plan.fiveTeams.find((x) => x.id === id)?.name ?? id;
  const published = Boolean(plan.plan?.publishedAt);
  const hidden = <input type="hidden" name="seasonId" value={plan.seasonId} />;
  const fieldSelect = (
    <select name="fieldId">
      {plan.fields.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </select>
  );
  const dates = [...new Set(plan.games.map((g) => g.date))];
  return (
    <Layout>
      <Heading>{t("admin.championnat.title")}</Heading>
      <Form method="get">
        <label>
          {t("admin.championnat.season")}{" "}
          <select name="season" defaultValue={plan.seasonId}>
            {plan.seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <button type="submit">{t("admin.championnat.show")}</button>
      </Form>
      {result?.error && <p role="alert">{t(`error.${result.error}`)}</p>}
      {!published && <p>{t("admin.championnat.draft")}</p>}

      <h2>{t("admin.championnat.dates")}</h2>
      <Form method="post">
        {hidden}
        <input type="hidden" name="intent" value="dates" />
        <label>
          {t("admin.championnat.first")} <input type="date" name="firstDate" defaultValue={plan.plan?.firstDate ?? ""} required />
        </label>{" "}
        <label>
          {t("admin.championnat.last")} <input type="date" name="lastDate" defaultValue={plan.plan?.lastDate ?? ""} required />
        </label>{" "}
        <button type="submit">{t("save")}</button>
      </Form>

      <h2>{t("admin.championnat.slots")}</h2>
      <ul>
        {plan.slots.map((s) => (
          <li key={s.id}>
            {s.startTime} {fieldName(s.fieldId)}{" "}
            <Form method="post" style={{ display: "inline" }}>
              {hidden}
              <input type="hidden" name="intent" value="removeSlot" />
              <input type="hidden" name="id" value={s.id} />
              <button type="submit">{t("admin.championnat.remove")}</button>
            </Form>
          </li>
        ))}
      </ul>
      <Form method="post">
        {hidden}
        <input type="hidden" name="intent" value="addSlot" />
        <label>
          {t("admin.championnat.field")} {fieldSelect}
        </label>{" "}
        <label>
          {t("admin.championnat.time")} <input name="startTime" placeholder="20:00" required />
        </label>{" "}
        <button type="submit">{t("admin.championnat.addSlot")}</button>
      </Form>

      <h2>{t("admin.championnat.changes")}</h2>
      <ul>
        {plan.changes.map((c) => {
          const slot = plan.slots.find((s) => s.id === c.slotId);
          return (
            <li key={c.id}>
              {c.date} - {t(`admin.championnat.kind.${c.kind}`)}: {slot ? `${slot.startTime} ${fieldName(slot.fieldId)}` : ""}
              {c.kind === "add" ? `${c.startTime} ${fieldName(c.fieldId)}` : ""}
              {c.kind === "change" ? ` -> ${fieldName(c.fieldId)}` : ""}{" "}
              <Form method="post" style={{ display: "inline" }}>
                {hidden}
                <input type="hidden" name="intent" value="removeChange" />
                <input type="hidden" name="id" value={c.id} />
                <button type="submit">{t("admin.championnat.remove")}</button>
              </Form>
            </li>
          );
        })}
      </ul>
      <Form method="post">
        {hidden}
        <input type="hidden" name="intent" value="addChange" />
        <label>
          {t("admin.championnat.date")} <input type="date" name="date" required />
        </label>{" "}
        <label>
          {t("admin.championnat.kind")}{" "}
          <select name="kind">
            {(["add", "remove", "change"] as const).map((k) => (
              <option key={k} value={k}>
                {t(`admin.championnat.kind.${k}`)}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          {t("admin.championnat.slot")}{" "}
          <select name="slotId">
            {plan.slots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.startTime} {fieldName(s.fieldId)}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          {t("admin.championnat.field")} {fieldSelect}
        </label>{" "}
        <label>
          {t("admin.championnat.time")} <input name="startTime" placeholder="20:00" />
        </label>{" "}
        <button type="submit">{t("admin.championnat.addChange")}</button>
      </Form>

      {!published && (
        <Form method="post">
          {hidden}
          <input type="hidden" name="intent" value="generate" />
          <button type="submit">{t(plan.games.length ? "admin.championnat.regenerate" : "admin.championnat.generate")}</button>
        </Form>
      )}

      {plan.games.length > 0 && (
        <>
          <h2>{t("admin.championnat.fixtures")}</h2>
          {dates.map((date) => (
            <section key={date}>
              <h3>{date}</h3>
              <ul>
                {plan.games
                  .filter((g) => g.date === date)
                  .map((g) => (
                    <li key={`${slotKey(g)}`}>
                      {g.startTime} {fieldName(g.fieldId)}: {teamName(g.teamA)} - {teamName(g.teamB)}
                    </li>
                  ))}
              </ul>
            </section>
          ))}

          <h2>{t("admin.championnat.counts")}</h2>
          {plan.counts.map((c) => (
            <section key={c.team.id}>
              <h3>{c.team.name}</h3>
              <ul>
                <li>
                  {t("admin.championnat.byes")}: {c.byes}
                </li>
                <li>
                  {t("admin.championnat.opponents")}:{" "}
                  {plan.fiveTeams
                    .filter((o) => o.id !== c.team.id)
                    .map((o) => `${o.name} ${c.opponents[o.id] ?? 0}`)
                    .join(", ")}
                </li>
                <li>
                  {t("admin.championnat.fields")}:{" "}
                  {Object.entries(c.fields)
                    .map(([f, n]) => `${fieldName(f)} ${n}`)
                    .join(", ")}
                </li>
                <li>
                  {t("admin.championnat.slotsCount")}:{" "}
                  {Object.entries(c.slots)
                    .map(([k, n]) => `${k.split("@")[1]} ${fieldName(k.split("@")[0])} ${n}`)
                    .join(", ")}
                </li>
              </ul>
            </section>
          ))}
        </>
      )}
    </Layout>
  );
}
