import { env } from "cloudflare:workers";
import type { Route } from "./+types/files";

export async function loader({ params }: Route.LoaderArgs) {
  const key = params["*"];
  const object = key?.startsWith("sections/") ? await env.FILES.get(key) : null;
  if (!object) throw new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
      // Each upload gets a new key, so a file never changes under its address.
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
