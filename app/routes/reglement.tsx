import { env } from "cloudflare:workers";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { CopyLinkButton } from "../components/CopyLinkButton";
import { Layout } from "../components/Layout";
import { PitchBanner } from "../components/PitchBanner";
import { Tabs } from "../components/Tabs";
import { localized, prefixFor, useLang, useT } from "../i18n";
import { isRulebookTab, isRuleTab, parseRulebook, RULE_TABS, type RuleTab } from "../rules";
import { addRuleDocument, getRulebook, listRuleDocuments, removeRuleDocument } from "../rules.server";
import { canSee } from "../sections";
import { currentView, requireAdherent, signInRedirect } from "../session.server";
import type { Route } from "./+types/reglement";

export async function loader({ request }: Route.LoaderArgs) {
  const view = await currentView(request);
  if (!canSee("adherent", view)) throw signInRedirect(request);
  const param = new URL(request.url).searchParams.get("tab");
  const tab: RuleTab = isRuleTab(param) ? param : "association";
  return {
    tab,
    admin: view === "admin",
    rulebook: isRulebookTab(tab) ? await getRulebook(env.DB, view, tab) : null,
    documents: tab === "foot7" ? await listRuleDocuments(env.DB, view) : [],
  };
}

export async function action({ request }: Route.ActionArgs) {
  const { view } = await requireAdherent(request);
  const form = await request.formData();
  if (form.get("intent") === "remove") {
    await removeRuleDocument(env.DB, env.FILES, view, String(form.get("id") ?? ""));
    return {};
  }
  const file = form.get("file");
  return addRuleDocument(env.DB, env.FILES, view, {
    name: String(form.get("name") ?? ""),
    file: file instanceof File ? file : null,
  });
}

export default function Reglement() {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  const { tab, admin, rulebook, documents } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const book = rulebook ? parseRulebook(localized(lang, rulebook.textFr, rulebook.textEn)) : null;
  return (
    <Layout>
      <PitchBanner title={t("reglement.title")} />
      <div className="reading">
        <div className="reading-tools">
          <Link to={`${prefix}/adherent`}>{t("reglement.back")}</Link>
          <CopyLinkButton label={t("reglement.copyLink")} />
        </div>
        <Tabs
          label={t("reglement.title")}
          tabs={RULE_TABS.map((name) => ({ to: `${prefix}/reglement?tab=${name}`, label: t(`reglement.tab.${name}`), active: name === tab }))}
        />
        <div className="card">
      {book && (
        <>
          <p>{t(`reglement.intro.${tab as "association" | "foot5"}`)}</p>
          {book.groups.length === 0 && <p>{t("reglement.empty")}</p>}
          {book.groups.map((group) => (
            <section key={group.letter} className="rule-group">
              <h2>
                <span className="rule-letter">{group.letter}</span>
                {group.title}
              </h2>
              <ul className="rules">
                {group.rules.map((rule) => (
                  <li key={rule.number} id={`rule-${rule.number}`} data-highlight={rule.highlight || undefined}>
                    <span className="rule-number">{rule.number}</span>
                    <div>
                      {rule.highlight ? <strong>{rule.text}</strong> : rule.text}
                      {rule.items.length > 0 && (
                        <ul>
                          {rule.items.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {book.closing && <p>{book.closing}</p>}
          {admin && (
            <p>
              <Link to={`${prefix}/admin/reglement?tab=${tab}`}>{t("reglement.edit")}</Link>
            </p>
          )}
        </>
      )}
      {tab === "foot7" && (
        <section>
          <h2>{t("reglement.documents")}</h2>
          {documents.length === 0 && <p>{t("reglement.noDocuments")}</p>}
          <ul>
            {documents.map((doc) => (
              <li key={doc.id}>
                {doc.name}{" "}
                <a href={`/reglement/documents/${doc.id}`} target="_blank" rel="noreferrer">
                  {t("reglement.openPdf")}
                </a>
                {admin && (
                  <Form method="post">
                    <input type="hidden" name="intent" value="remove" />
                    <input type="hidden" name="id" value={doc.id} />
                    <button type="submit">{t("reglement.remove")}</button>
                  </Form>
                )}
              </li>
            ))}
          </ul>
          {admin && (
            <Form method="post" encType="multipart/form-data">
              {result?.error && <p role="alert">{t(result.error === "name" ? "reglement.errorName" : "reglement.errorFile")}</p>}
              <label>
                {t("reglement.documentName")} <input name="name" required />
              </label>{" "}
              <label>
                {t("reglement.documentFile")} <input type="file" name="file" accept="application/pdf" required />
              </label>{" "}
              <button type="submit">{t("reglement.add")}</button>
            </Form>
          )}
        </section>
      )}
        </div>
      </div>
    </Layout>
  );
}
