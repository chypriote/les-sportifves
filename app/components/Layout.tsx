import type { ReactNode } from "react";
import { Link, NavLink, useLocation, useRouteLoaderData } from "react-router";
import { localePath, prefixFor, useLang, useT } from "../i18n";
import { pick } from "../sections";
import type { loader as rootLoader } from "../root";
import { LanguageSwitcher } from "./LanguageSwitcher";

const ADMIN_LINKS = [
  ["/admin/people", "admin.people.title"],
  ["/admin/teams", "admin.teams.title"],
  ["/admin/championnat", "admin.championnat.title"],
  ["/admin/tournaments", "admin.tournaments.title"],
  ["/admin/open-events", "admin.openEvents.title"],
  ["/admin/opponents", "admin.opponents.title"],
  ["/admin/payments", "admin.payments.title"],
  ["/admin/seasons", "admin.seasons.title"],
  ["/admin/certificates", "docs.missing.link"],
] as const;

export function Layout({ children, public: isPublic = false }: { children: ReactNode; public?: boolean }) {
  const lang = useLang();
  const t = useT();
  const { pathname } = useLocation();
  const links = useRouteLoaderData<typeof rootLoader>("root")?.headerLinks ?? [];
  const admin = /^\/(en\/)?admin(\/|$)/.test(pathname);
  return (
    <div className={isPublic ? "page public" : "page"}>
      <header className="navbar">
        <Link className="brand" to={localePath(lang)}>
          <img src="/logo.png" alt="" width={36} height={36} />
          <span>Les Sportif.ve.s</span>
        </Link>
        {links.length > 0 && (
          <nav className="links">
            {links.map((link, i) => (
              <a key={i} className={link.join ? "button" : undefined} href={link.url}>
                {pick(lang, link.label)}
              </a>
            ))}
          </nav>
        )}
        <LanguageSwitcher />
      </header>
      {admin ? (
        <div className="admin">
          <nav className="admin-nav">
            {ADMIN_LINKS.map(([path, key]) => (
              <NavLink key={path} to={prefixFor(lang) + path}>
                {t(key)}
              </NavLink>
            ))}
          </nav>
          <main>{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </div>
  );
}
