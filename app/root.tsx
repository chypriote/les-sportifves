import { env } from "cloudflare:workers";
import type { LinksFunction } from "react-router";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import appCss from "./app.css?url";
import { ErrorPage } from "./components/ErrorPage";
import { useLang } from "./i18n";
import { listLinkedSections } from "./sections.server";
import { currentIdentity, currentView } from "./session.server";

export const links: LinksFunction = () => [
  { rel: "icon", type: "image/png", href: "/logo.png" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@900&family=Work+Sans:wght@400..700&display=swap",
  },
  { rel: "stylesheet", href: appCss },
];

export async function loader({ request }: Route.LoaderArgs) {
  const sections = await listLinkedSections(env.DB, "header", env.HELLOASSO_ORGANIZATION);
  return { headerLinks: sections.flatMap((s) => s.content.buttons), view: await currentView(request), identity: await currentIdentity(request) };
}

export function Layout({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const root = useRouteLoaderData<typeof loader>("root");
  const status = isRouteErrorResponse(error) ? error.status : 500;
  return <ErrorPage status={status} signedIn={root?.view === "adherent" || root?.view === "admin"} />;
}
