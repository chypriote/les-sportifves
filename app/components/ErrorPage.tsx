import { Form, Link } from "react-router";
import { localePath, prefixFor, useLang, useT } from "../i18n";
import { Heading } from "./Heading";
import { Layout } from "./Layout";
import { StateFrame } from "./StateFrame";

// What the root error boundary shows: 401 is the sign-in-required state, 403 the red card, 404 the offside page.
export function ErrorPage({ status, signedIn }: { status: number; signedIn: boolean }) {
  const t = useT();
  const lang = useLang();
  const prefix = prefixFor(lang);
  return (
    <Layout public={!signedIn}>
      {status === 404 ? (
        <StateFrame tag={t("state.offside")} code="404" title={t("state.notFound.title")}>
          <p className="state-actions">
            <Link className="button" to={localePath(lang)}>
              {t("state.notFound.home")}
            </Link>
          </p>
        </StateFrame>
      ) : status === 403 ? (
        <StateFrame danger code="403" title={t("state.forbidden.title")}>
          <p>{t("state.forbidden.text")}</p>
          <p className="state-actions">
            <Link className="button" to={signedIn ? `${prefix}/me` : localePath(lang)}>
              {t("state.forbidden.me")}
            </Link>
            <Link className="button secondary" to={`${prefix}/contact`}>
              {t("state.forbidden.contact")}
            </Link>
          </p>
        </StateFrame>
      ) : status === 401 ? (
        <StateFrame tag={t("state.signIn.tag")} title={t("state.signIn.title")}>
          <p className="state-notice" role="status">
            {t("state.signIn.notice")}
          </p>
          <Form method="post" action={`${prefix}/sign-in`} className="state-form">
            <label>
              {t("signIn.email")} <input type="email" name="email" required autoComplete="email" />
            </label>
            <button type="submit">{t("state.signIn.submit")}</button>
          </Form>
        </StateFrame>
      ) : (
        <Heading>{status}</Heading>
      )}
    </Layout>
  );
}
