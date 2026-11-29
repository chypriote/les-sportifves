import { env } from "cloudflare:workers";
import { currentView } from "../session.server";
import { readRuleDocument } from "../rules.server";
import type { Route } from "./+types/rule-document";

export async function loader({ request, params }: Route.LoaderArgs) {
  const object = await readRuleDocument(env.DB, env.FILES, await currentView(request), params.id);
  return new Response(object.body, { headers: { "content-type": "application/pdf", "cache-control": "private, max-age=3600" } });
}
