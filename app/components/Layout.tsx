import { useState, type ReactNode } from "react";
import { Form, Link, NavLink, useLocation, useRouteLoaderData } from "react-router";
import { localePath, prefixFor, useLang, useT } from "../i18n";
import { ADMIN_GROUPS, memberGroups, panelPath, spaceFor, type LinkGroup, type Space } from "../panel";
import { pick } from "../sections";
import type { loader as rootLoader } from "../root";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Layout({ children, public: isPublic = false }: { children: ReactNode; public?: boolean }) {
  const lang = useLang();
  const t = useT();
  const root = useRouteLoaderData<typeof rootLoader>("root");
  const headerLinks = root?.headerLinks ?? [];
  // Internal links and the join button are the navbar buttons; the other links go to the strip and the footer.
  const isButton = (link: { url: string; join?: boolean }) => link.join || link.url.startsWith("/");
  const view = root?.view ?? null;
  const hasPanel = view === "adherent" || view === "admin";
  // A person with a panel gets the "panel.go" button in place of the internal links.
  const buttons = headerLinks.filter((link) => (hasPanel ? link.join : isButton(link)));
  const outside = headerLinks.filter((link) => !isButton(link));
  const identity = root?.identity ?? null;
  const labels = identity?.role
    ? identity.role.kind === "admin"
      ? [t("admin.role")]
      : identity.role.kind === "free"
        ? [t("nav.free")]
        : identity.role.teams.map((x) => `${t(x.format === "five" ? "nav.captain5" : "nav.captain7")} · ${x.name}`)
    : [];
  const inPanel = hasPanel && !isPublic;
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const space = spaceFor(useLocation().pathname);
  const spaceLink = (target: Space, to: string) => (
    <Link to={to} aria-current={space === target ? "page" : undefined} onClick={() => setOpen(false)}>
      {t(`panel.space.${target}`)}
    </Link>
  );
  const switcher = (
    <div className="space-switch">
      {spaceLink("me", prefixFor(lang) + "/me")}
      {spaceLink("admin", prefixFor(lang) + "/admin/people")}
    </div>
  );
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
      <a className="skip-link" href="#main">
        {t("skip")}
      </a>
      {!inPanel && (
        <div className="strip">
          {outside.map((link, i) => (
            <a key={i} href={link.url}>
              {pick(lang, link.label)}
            </a>
          ))}
          <LanguageSwitcher />
        </div>
      )}
      <header className="navbar">
        <div className="brand-block">
          <Link className="brand" to={localePath(lang)}>
            <img src="/logo.png" alt="" width={36} height={36} />
            <span>Les Sportif.ve.s</span>
          </Link>
          {inPanel && <LanguageSwitcher />}
        </div>
        {isPublic && buttons.length > 0 && (
          <>
            <button type="button" className="nav-toggle" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              {t("panel.menu")}
            </button>
            <nav className={menuOpen ? "links open" : "links"}>
              {buttons.map((link, i) => (
                <a key={i} className={link.join ? "button" : "button secondary"} href={link.url}>
                  {pick(lang, link.label)}
                </a>
              ))}
            </nav>
          </>
        )}
        {view === "admin" && !isPublic && <div className="navbar-switch">{switcher}</div>}
        {hasPanel && !isPublic && (
          <button type="button" className="menu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t("panel.menu")}
          </button>
        )}
        {identity && (
          <div className="who">
            <span className="initials" aria-hidden="true">
              {identity.name.split(/\s+/).slice(0, 2).map((word) => word[0] ?? "").join("").toUpperCase()}
            </span>
            <strong>{identity.name}</strong>
            {labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        )}
        {isPublic && hasPanel && (
          <Link className="button" to={panelPath(view, lang)}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <rect x="3" y="3" width="7" height="9" rx="1" />
              <rect x="14" y="3" width="7" height="5" rx="1" />
              <rect x="14" y="12" width="7" height="9" rx="1" />
              <rect x="3" y="16" width="7" height="5" rx="1" />
            </svg>
            <span>{t("panel.go")}</span>
          </Link>
        )}
        {identity && (
          <Form method="post" action="/sign-out" className="inline">
            <button type="submit" className="sign-out" aria-label={t("signOut")} data-tip={t("signOut")}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </Form>
        )}
      </header>
      {hasPanel && !isPublic ? (
        <div className="admin">
          {open && <button type="button" className="drawer-backdrop" aria-label={t("panel.menu")} onClick={() => setOpen(false)} />}
          <nav className={open ? "admin-nav open" : "admin-nav"}>
            {view === "admin" && <div className="drawer-switch">{switcher}</div>}
            {(view === "admin" && space === "admin" ? ADMIN_GROUPS : memberGroups(identity?.nav ?? null)).map(group)}
            {identity && (
              <div className="drawer-who">
                <strong>{identity.name}</strong>
                {labels.map((label) => (
                  <span key={label}>{label}</span>
                ))}
                <Form method="post" action="/sign-out">
                  <button type="submit" className="sign-out">
                    {t("signOut")}
                  </button>
                </Form>
              </div>
            )}
          </nav>
          <main id="main">{children}</main>
        </div>
      ) : (
        <main id="main">{children}</main>
      )}
      {isPublic && (
        <footer className="footer">
          <img src="/logo.png" alt="" width={56} height={56} />
          <nav className="footer-links">
            <Link to={`${prefixFor(lang)}/contact`}>{t("contact.title")}</Link>
            <Link to={`${prefixFor(lang)}/sign-in`}>{t("signIn.link")}</Link>
            {outside.map((link, i) => (
              <a key={i} href={link.url}>
                {pick(lang, link.label)}
              </a>
            ))}
          </nav>
          <LanguageSwitcher />
          <small>© {new Date().getFullYear()} Les Sportif.ve.s</small>
        </footer>
      )}
    </div>
  );
}
