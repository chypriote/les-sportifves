import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("en", "routes/home.tsx", { id: "home-en" }),
  route("sign-in", "routes/sign-in.tsx"),
  route("en/sign-in", "routes/sign-in.tsx", { id: "sign-in-en" }),
  route("sign-out", "routes/sign-out.tsx"),
  route("api/auth/*", "routes/auth-api.tsx"),
] satisfies RouteConfig;
