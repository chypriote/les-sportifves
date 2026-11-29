import { Form, useActionData, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { PhotoBand } from "../components/PhotoBand";
import { env } from "cloudflare:workers";
import { langFromPath, useLang, useT } from "../i18n";
import { panelPath } from "../panel";
import { authFor, today } from "../session.server";
import { viewFor } from "../views.server";
import type { Route } from "./+types/sign-in";

export async function action({ request }: Route.ActionArgs) {
  const email = String((await request.formData()).get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { status: "invalid" as const };
  const { pathname } = new URL(request.url);
  const lang = langFromPath(pathname);
  const view = await viewFor(env.DB, email, today());
  await authFor(request).api.signInMagicLink({
    headers: request.headers,
    body: {
      email,
      callbackURL: panelPath(view, lang),
      errorCallbackURL: pathname,
    },
  });
  return { status: "sent" as const };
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
          <p role="status">{t("signIn.sent")}</p>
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
