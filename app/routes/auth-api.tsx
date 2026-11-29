import { authFor } from "../session.server";
import type { Route } from "./+types/auth-api";

export const loader = ({ request }: Route.LoaderArgs) => authFor(request).handler(request);
export const action = ({ request }: Route.ActionArgs) => authFor(request).handler(request);
