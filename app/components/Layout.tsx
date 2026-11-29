import { useState, type ReactNode } from "react";
import { Link, NavLink, useRouteLoaderData } from "react-router";
import { localePath, prefixFor, useLang, useT } from "../i18n";
import { ADMIN_GROUPS, MEMBER_GROUPS, panelPath, type LinkGroup } from "../panel";
import { pick } from "../sections";
import type { loader as rootLoader } from "../root";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Layout({ children, public: isPublic = false }: { children: ReactNode; public?: boolean }) {
  const lang = useLang();
  const t = useT();
  const root = useRouteLoaderData<typeof rootLoader>("root");
  const links = root?.headerLinks ?? [];
  const view = root?.view ?? null;
  const identity = root?.identity ?? null;
  const labels = identity?.role
    ? identity.role.kind === "admin"
      ? [t("admin.role")]
      : identity.role.kind === "free"
        ? [t("nav.free")]
        : identity.role.teams.map((x) => `${t(x.format === "five" ? "nav.captain5" : "nav.captain7")} · ${x.name}`)
    : [];
  const hasPanel = view === "adherent" || view === "admin";
  const [open, setOpen] = useState(false);
  const group = ({ title, links }: LinkGroup) => (
    <div key={title} className="admin-nav-group">
      <p>{t(title)}</p>
      {links.map(([path, key]) => (
        <NavLink key={path} to={prefixFor(lang) + path} onClick={() => setOpen(false)}>
          {t(key)}
        </NavLink>
      ))}
    </div>
  );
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
        {identity && (
          <div className="who">
            <strong>{identity.name}</strong>
            {labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        )}
        {isPublic && hasPanel && (
          <Link className="button" to={panelPath(view, lang)}>
            {t("panel.go")}
          </Link>
        )}
      </header>
      {hasPanel && !isPublic ? (
        <div className="admin">
          <nav className={open ? "admin-nav open" : "admin-nav"}>
            <button type="button" className="menu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
              {t("panel.menu")}
            </button>
            {MEMBER_GROUPS.map(group)}
            {view === "admin" && ADMIN_GROUPS.map(group)}
          </nav>
          <main>{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </div>
  );
}
