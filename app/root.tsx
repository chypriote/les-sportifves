import { env } from "cloudflare:workers";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { useLang } from "./i18n";
import { listLinkedSections } from "./sections.server";

export async function loader() {
  const sections = await listLinkedSections(env.DB, "header", env.HELLOASSO_ORGANIZATION);
  return { headerLinks: sections.flatMap((s) => s.content.buttons) };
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
