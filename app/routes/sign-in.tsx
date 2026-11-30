import { Form, useActionData, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { PhotoBand } from "../components/PhotoBand";
import { env } from "cloudflare:workers";
import { langFromPath, useLang, useT } from "../i18n";
import { panelPath } from "../panel";
import { createAuth } from "../auth.server";
import { viewFor } from "../session.server";
import type { Route } from "./+types/sign-in";
import { today } from "../seasons.server";

export async function action({ request }: Route.ActionArgs) {
  const email = String((await request.formData()).get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { status: "invalid" as const };
  const { pathname } = new URL(request.url);
  const lang = langFromPath(pathname);
  const view = await viewFor(env.DB, email, today());
  // TEMPORARY (#413): the demo shows the sign-in link on the page and sends no email. Remove before production.
  let link = "";
  const demoMailer = {
    async send(mail: { text: string }) {
      link = mail.text.match(/https?:\/\/\S+/)?.[0] ?? "";
    },
  };
  await createAuth(env, new URL(request.url).origin, demoMailer).api.signInMagicLink({
    headers: request.headers,
    body: {
      email,
      callbackURL: panelPath(view, lang),
      errorCallbackURL: pathname,
    },
  });
  return { status: "sent" as const, link };
}

export default function SignIn() {
  const t = useT();
  const lang = useLang();
  const result = useActionData<typeof action>();
  const [params] = useSearchParams();
  return (
    <Layout public>
      <PhotoBand title={t("signIn.title")}>
        {params.has("error") && <p role="alert">{t("signIn.badLink")}</p>}
        {result?.status === "invalid" && <p role="alert">{t("signIn.invalidEmail")}</p>}
        {result?.status === "sent" ? (
          <p role="status">
            <a href={result.link}>{t("signIn.link")}</a>
          </p>
        ) : (
          <Form method="post" action={lang === "en" ? "/en/sign-in" : "/sign-in"}>
            <label>
              {t("signIn.email")} <input type="email" name="email" required autoComplete="email" />
            </label>{" "}
            <button type="submit">{t("signIn.submit")}</button>
          </Form>
        )}
      </PhotoBand>
    </Layout>
  );
}
