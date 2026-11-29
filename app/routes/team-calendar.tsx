import { env } from "cloudflare:workers";
import { getTeamFeed } from "../fixtures.server";
import type { Route } from "./+types/team-calendar";

// Public on purpose: Google Calendar subscribes without signing in. The random token is the access.
export async function loader({ params }: Route.LoaderArgs) {
  const ics = await getTeamFeed(env.DB, params.token);
  if (!ics) throw new Response("Not found", { status: 404 });
  return new Response(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" },
  });
}
