import { env } from "cloudflare:workers";
import { calendarFeed } from "../open-events.server";

// Public on purpose: Google Calendar subscribes without signing in.
export async function loader() {
  return new Response(await calendarFeed(env.DB, env.HELLOASSO_ORGANIZATION), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=900" },
  });
}
