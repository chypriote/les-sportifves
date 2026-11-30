import { env } from "cloudflare:workers";
import { useLoaderData } from "react-router";
import { ShoeAdviceAdmin } from "../components/ShoeAdviceAdmin";
import { requireRight } from "../session.server";
import { listShoeAdviceUsage } from "../shoe-advice.server";
import type { Route } from "./+types/admin-shoe-advice";

export async function loader({ request }: Route.LoaderArgs) {
  await requireRight(request, "admin");
  return { advice: await listShoeAdviceUsage(env.DB, "admin") };
}

export default function AdminShoeAdvice() {
  const { advice } = useLoaderData<typeof loader>();
  return <ShoeAdviceAdmin advice={advice} />;
}
