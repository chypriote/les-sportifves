import { env } from "cloudflare:workers";
import { championnatFeed } from "../championnat.server";
import type { Route } from "./+types/championnat-feed";

// Not signed in on purpose: Google Calendar subscribes without signing in, so the random token is the key.
export async function loader({ params }: Route.LoaderArgs) {
  const feed = await championnatFeed(env.DB, params.token);
  if (feed === null) throw new Response("Not found", { status: 404 });
  return new Response(feed, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" } });
}
