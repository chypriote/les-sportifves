import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("en", "routes/home.tsx", { id: "home-en" }),
  route("sign-in", "routes/sign-in.tsx"),
  route("en/sign-in", "routes/sign-in.tsx", { id: "sign-in-en" }),
  route("sign-out", "routes/sign-out.tsx"),
  route("admin/people", "routes/admin-people.tsx"),
  route("en/admin/people", "routes/admin-people.tsx", { id: "admin-people-en" }),
  route("admin/people/:id", "routes/admin-person.tsx"),
  route("en/admin/people/:id", "routes/admin-person.tsx", { id: "admin-person-en" }),
  route("api/auth/*", "routes/auth-api.tsx"),
] satisfies RouteConfig;
