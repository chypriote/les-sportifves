import { env } from "cloudflare:workers";
import { readPersonFile } from "../documents.server";
import { requireRight } from "../session.server";
import type { Route } from "./+types/person-file";

export async function loader({ request, params }: Route.LoaderArgs) {
  if (params.kind !== "photo" && params.kind !== "certificate" && params.kind !== "questionnaire") throw new Response("Not found", { status: 404 });
  const viewer = await requireRight(request, "adherent");
  const object = await readPersonFile(env.DB, env.FILES, viewer, params.kind, params.id);
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}
