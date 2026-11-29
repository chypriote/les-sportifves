import { env } from "cloudflare:workers";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { Heading } from "../components/Heading";
import { Layout } from "../components/Layout";
import { formText } from "../form";
import { langFromPath, prefixFor, useLang, useT } from "../i18n";
import { requireAdmin } from "../session.server";
import { getShoeAdvice, saveShoeAdvice, type ShoeAdviceErrors } from "../shoe-advice.server";
import type { Route } from "./+types/admin-shoe-advice-edit";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireAdmin(request);
  return { advice: params.id ? await getShoeAdvice(env.DB, "admin", params.id) : null };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const form = await request.formData();
  const picture = form.get("picture");
  const result = await saveShoeAdvice(env.DB, env.FILES, "admin", params.id ?? null, {
    nameFr: formText(form, "nameFr"),
    nameEn: formText(form, "nameEn"),
    textFr: formText(form, "textFr"),
    textEn: formText(form, "textEn"),
    picture: picture instanceof File && picture.size > 0 ? picture : null,
  });
  if ("errors" in result) return { errors: result.errors };
  return redirect(`${prefixFor(langFromPath(new URL(request.url).pathname))}/admin/shoe-advice`);
}

export default function AdminShoeAdviceEdit() {
  const t = useT();
  const prefix = prefixFor(useLang());
  const { advice } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const errors: ShoeAdviceErrors = result?.errors ?? {};
  const bad = (key: keyof ShoeAdviceErrors) => (errors[key] ? { "aria-invalid": true as const } : {});
  return (
    <Layout>
      <Heading>{advice ? advice.nameFr : t("shoeAdvice.new")}</Heading>
      {Object.keys(errors).length > 0 && <p role="alert">{t("shoeAdvice.error")}</p>}
      <Form method="post" encType="multipart/form-data">
        <p>
          <label>
            {t("shoeAdvice.nameFr")} <input name="nameFr" defaultValue={advice?.nameFr} required {...bad("nameFr")} />
          </label>
        </p>
        <p>
          <label>
            {t("shoeAdvice.nameEn")} <input name="nameEn" defaultValue={advice?.nameEn ?? ""} />
          </label>
        </p>
        <p>
          <label>
            {t("shoeAdvice.textFr")}
            <br />
            <textarea name="textFr" defaultValue={advice?.textFr} required {...bad("textFr")} />
          </label>
        </p>
        <p>
          <label>
            {t("shoeAdvice.textEn")}
            <br />
            <textarea name="textEn" defaultValue={advice?.textEn ?? ""} />
          </label>
        </p>
        <p>
          {advice?.r2Key && <img src={`/shoe-advice/${advice.id}/picture`} alt="" width={160} />}
          <label>
            {t("shoeAdvice.picture")}{" "}
            <input type="file" name="picture" accept="image/*" required={!advice?.r2Key} {...bad("picture")} />
          </label>
          {advice?.r2Key && <> {t("shoeAdvice.pictureKept")}</>}
        </p>
        <button type="submit">{t("shoeAdvice.save")}</button>
      </Form>
      <p>
        <Link to={`${prefix}/admin/shoe-advice`}>{t("shoeAdvice.back")}</Link>
      </p>
    </Layout>
  );
}
