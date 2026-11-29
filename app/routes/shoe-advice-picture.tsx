import { env } from "cloudflare:workers";
import { currentView } from "../session.server";
import { readShoePicture } from "../shoe-advice.server";
import type { Route } from "./+types/shoe-advice-picture";

export async function loader({ request, params }: Route.LoaderArgs) {
  const object = await readShoePicture(env.DB, env.FILES, await currentView(request), params.id);
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
    },
  });
}
