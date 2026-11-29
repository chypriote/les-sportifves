import type { ReactNode } from "react";
import { useRouteLoaderData } from "react-router";
import { useLang } from "../i18n";
import { pick } from "../sections";
import type { loader as rootLoader } from "../root";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Layout({ children }: { children: ReactNode }) {
  const lang = useLang();
  const links = useRouteLoaderData<typeof rootLoader>("root")?.headerLinks ?? [];
  return (
    <>
      <header>
        <LanguageSwitcher />
        {links.length > 0 && (
          <nav>
            {links.map((link, i) => (
              <a key={i} href={link.url}>
                {pick(lang, link.label)}
              </a>
            ))}
          </nav>
        )}
      </header>
      <main>{children}</main>
    </>
  );
}
