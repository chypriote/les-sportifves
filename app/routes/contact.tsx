import { env } from "cloudflare:workers";
import { Link, useActionData } from "react-router";
import { submitContact, verifyTurnstile } from "../contact.server";
import { Layout } from "../components/Layout";
import { PhotoBand } from "../components/PhotoBand";
import { prefixFor, useLang, useT } from "../i18n";
import { mailerFor } from "../mail.server";
import type { Route } from "./+types/contact";

export async function action({ request }: Route.ActionArgs) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  const status = await submitContact(
    { db: env.DB, mailer: mailerFor(env), verify: (token, remoteIp) => verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, remoteIp) },
    await request.formData(),
    ip,
  );
  return { status };
}

export default function Contact() {
  const t = useT();
  const lang = useLang();
  const result = useActionData<typeof action>();
  return (
    <Layout public>
      <PhotoBand title={t("contact.title")}>
        {result && <p role={result.status === "sent" ? "status" : "alert"}>{t(`contact.${result.status}`)}</p>}
        <Link to={prefixFor(lang) || "/"}>{t("contact.back")}</Link>
      </PhotoBand>
    </Layout>
  );
}
