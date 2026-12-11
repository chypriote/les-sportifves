import { env } from "cloudflare:workers";
import { Form, Link, redirect, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { formText } from "../form";
import { langFromPath, prefixFor, useLang, useT } from "../i18n";
import { isRulebookTab } from "../rules";
import { getRulebook, saveRulebook } from "../rules.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/admin-reglement";

const tabOf = (request: Request) => {
  const tab = new URL(request.url).searchParams.get("tab");
  return isRulebookTab(tab) ? tab : "association";
};

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const tab = tabOf(request);
  return { tab, ...(await getRulebook(env.DB, "admin", tab)) };
}

export async function action({ request }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const tab = tabOf(request);
  const form = await request.formData();
  await saveRulebook(env.DB, "admin", tab, { textFr: formText(form, "textFr"), textEn: formText(form, "textEn") });
  return redirect(`${prefixFor(langFromPath(new URL(request.url).pathname))}/reglement?tab=${tab}`);
}

export default function AdminReglement() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { tab, textFr, textEn } = useLoaderData<typeof loader>();
  return (
    <Layout>
      <Heading>{t(`reglement.tab.${tab}`)}</Heading>
      <p>{t("reglement.format")}</p>
      <Form method="post">
        <p>
          <label>
            {t("reglement.textFr")}
            <br />
            <textarea name="textFr" rows={20} cols={80} defaultValue={textFr} />
          </label>
        </p>
        <p>
          <label>
            {t("reglement.textEn")}
            <br />
            <textarea name="textEn" rows={20} cols={80} defaultValue={textEn} />
          </label>
        </p>
        <div className="form-actions">
          <button type="submit">{t("reglement.save")}</button>
          <Link className="button secondary" to={`${prefix}/reglement?tab=${tab}`}>
            {t("reglement.cancel")}
          </Link>
        </div>
      </Form>
    </Layout>
  );
}
