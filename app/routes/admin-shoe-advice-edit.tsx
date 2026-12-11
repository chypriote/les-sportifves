import { env } from "cloudflare:workers";
import { redirect, useLoaderData } from "react-router";
import { ShoeAdviceAdmin } from "../components/ShoeAdviceAdmin";
import { formText } from "../form";
import { langFromPath, prefixFor } from "../i18n";
import { requireRight } from "../session.server";
import { deleteShoeAdvice, listShoeAdviceUsage, saveShoeAdvice } from "../shoe-advice.server";
import type { Route } from "./+types/admin-shoe-advice-edit";
import { dispatch } from "../action";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  const advice = await listShoeAdviceUsage(env.DB, "admin");
  const selected = params.id ? advice.find((a) => a.id === params.id) : undefined;
  if (params.id && !selected) throw new Response(null, { status: 404 });
  return { advice, selected };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireRight(request, "admin");
  const form = await request.formData();
  const list = `${prefixFor(langFromPath(new URL(request.url).pathname))}/admin/shoe-advice`;
  const save = async () => {
    const picture = form.get("picture");
    const result = await saveShoeAdvice(env.DB, env.FILES, "admin", params.id ?? null, {
      nameFr: formText(form, "nameFr"),
      nameEn: formText(form, "nameEn"),
      textFr: formText(form, "textFr"),
      textEn: formText(form, "textEn"),
      picture: picture instanceof File && picture.size > 0 ? picture : null,
    });
    if ("errors" in result) return { errors: result.errors };
    return redirect(list);
  };
  return dispatch(form, {
    delete: async () => {
      if (!params.id) return save();
      await deleteShoeAdvice(env.DB, env.FILES, "admin", params.id);
      return redirect(list);
    },
    save,
    "": save,
  });
}

export default function AdminShoeAdviceEdit() {
  const { advice, selected } = useLoaderData<typeof loader>();
  return <ShoeAdviceAdmin advice={advice} selected={selected} creating={!selected} />;
}
