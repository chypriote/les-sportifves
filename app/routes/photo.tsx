import { env } from "cloudflare:workers";
import { readPhoto } from "../fields.server";
import { currentView } from "../session.server";
import type { Route } from "./+types/photo";

export async function loader({ request, params }: Route.LoaderArgs) {
  const object = await readPhoto(env.DB, env.FILES, await currentView(request), params.id);
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
    },
  });
}
