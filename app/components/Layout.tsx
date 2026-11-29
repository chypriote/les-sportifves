import { useState, type ReactNode } from "react";
import { Link, NavLink, useRouteLoaderData } from "react-router";
import { localePath, prefixFor, useLang, useT } from "../i18n";
import type { MessageKey } from "../i18n/fr";
import { ADMIN_LINKS, MEMBER_LINKS, panelPath } from "../panel";
import { pick } from "../sections";
import type { loader as rootLoader } from "../root";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Layout({ children, public: isPublic = false }: { children: ReactNode; public?: boolean }) {
  const lang = useLang();
  const t = useT();
  const root = useRouteLoaderData<typeof rootLoader>("root");
  const links = root?.headerLinks ?? [];
  const view = root?.view ?? null;
  const hasPanel = view === "adherent" || view === "admin";
  const [open, setOpen] = useState(false);
  const item = ([path, key]: readonly [string, MessageKey]) => (
    <NavLink key={path} to={prefixFor(lang) + path} onClick={() => setOpen(false)}>
      {t(key)}
    </NavLink>
  );
  return (
    <div className={isPublic ? "page public" : "page"}>
      <header className="navbar">
        <Link className="brand" to={localePath(lang)}>
          <img src="/logo.png" alt="" width={36} height={36} />
          <span>Les Sportif.ve.s</span>
        </Link>
        {isPublic && hasPanel && (
          <Link className="button" to={panelPath(view, lang)}>
            {t("panel.go")}
          </Link>
        )}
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
      {hasPanel && !isPublic ? (
        <div className="admin">
          <nav className={open ? "admin-nav open" : "admin-nav"}>
            <button type="button" className="menu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
              {t("panel.menu")}
            </button>
            {MEMBER_LINKS.map(item)}
            {view === "admin" && ADMIN_LINKS.map(item)}
          </nav>
          <main>{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </div>
  );
}
