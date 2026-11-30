import { env } from "cloudflare:workers";
import { Form, Link, useLoaderData, useSearchParams } from "react-router";
import { filterChangeRequests, listAllChangeRequests, markDone } from "../change-requests.server";
import { EmptyList } from "../components/EmptyList";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { useDates } from "../dates";
import { useLang, useT } from "../i18n";
import { formText } from "../form";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-change-requests";
import { dispatch } from "../action";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const url = new URL(request.url);
  const all = await listAllChangeRequests(env.DB);
  return {
    requests: filterChangeRequests(all, url.searchParams.get("q") ?? "", url.searchParams.get("done") === "1"),
    openCount: all.filter((r) => r.state === "open").length,
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  return dispatch(form, {
    done: async () => {
      await markDone(env.DB, formText(form, "id"));
      return {};
    },
  });
}

const iconProps = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export default function AdminChangeRequests() {
  const t = useT();
  const fmt = useDates();
  const prefix = useLang() === "en" ? "/en" : "";
  const { requests, openCount } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const showDone = params.get("done") === "1";
  const toggled = new URLSearchParams(params);
  if (showDone) toggled.delete("done");
  else toggled.set("done", "1");
  return (
    <Layout>
      <PitchBanner title={t("changeRequests.title")} />
      <div className="tool-line">
        <Form method="get" role="search">
          <input type="search" name="q" defaultValue={params.get("q") ?? ""} placeholder={t("changeRequests.search")} aria-label={t("changeRequests.search")} />
          {showDone && <input type="hidden" name="done" value="1" />}
        </Form>
        <Link className="button secondary icon-button tip" to={`?${toggled}`} aria-current={showDone ? "true" : undefined} aria-label={t("changeRequests.showDone")} data-tip={t("changeRequests.showDone")}>
          <svg {...iconProps}>
            <path d="m5 12 5 5L20 7" />
          </svg>
        </Link>
      </div>
      <p>{t("changeRequests.toHandle").replace("{n}", String(openCount))}</p>
      {requests.length === 0 ? (
        <EmptyList columns={[t("changeRequests.colDate"), t("changeRequests.colPerson"), t("changeRequests.colRequest")]} text={t("changeRequests.empty")} />
      ) : (
        <table className="change-requests">
          <thead>
            <tr>
              <th>{t("changeRequests.colDate")}</th>
              <th>{t("changeRequests.colPerson")}</th>
              <th>{t("changeRequests.colRequest")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id} className={r.state === "done" ? "done" : undefined}>
                <td data-label={t("changeRequests.colDate")}>{fmt.date(r.createdAt)}</td>
                <td data-label={t("changeRequests.colPerson")}>
                  {r.firstName} {r.surname}
                </td>
                <td className="request-body">{r.body}</td>
                <td className="request-actions">
                  {r.state === "open" ? (
                    <Form method="post">
                      <input type="hidden" name="intent" value="done" />
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit">{t("changeRequests.markDone")}</button>
                    </Form>
                  ) : (
                    <span className="pill neutral">{t("changeRequests.doneOn").replace("{date}", fmt.date(r.doneAt ?? r.createdAt))}</span>
                  )}
                  <Link className="button secondary icon-button tip" to={`${prefix}/admin/people/${r.personId}`} aria-label={t("changeRequests.openRecord")} data-tip={t("changeRequests.openRecord")}>
                    <svg {...iconProps}>
                      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                    </svg>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Layout>
  );
}
