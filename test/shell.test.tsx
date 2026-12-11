import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { Layout } from "../app/components/Layout";

const headerLinks = [
  { label: { fr: "Espace Adhérent.e.s", en: "" }, url: "/adherent" },
  { label: { fr: "Linktree", en: "" }, url: "https://linktr.ee/x" },
  { label: { fr: "Facebook", en: "" }, url: "https://facebook.com/x" },
  { label: { fr: "Je veux m'inscrire !", en: "" }, url: "https://pay.example/", join: true },
];

function render(isPublic: boolean, path = "/", identity: unknown = null) {
  const Stub = createRoutesStub([
    { id: "root", path: "*", Component: () => <Layout public={isPublic}>x</Layout> },
  ]);
  return renderToString(
    <Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks, view: identity ? "adherent" : null, identity } } }} />,
  );
}

describe("page shell", () => {
  it("puts the top strip before the navbar on every page", () => {
    for (const isPublic of [true, false]) {
      const html = render(isPublic);
      const strip = html.indexOf('class="strip"');
      expect(strip).toBeGreaterThan(-1);
      expect(strip).toBeLessThan(html.indexOf('class="navbar"'));
      const stripHtml = html.slice(strip, html.indexOf("</div>", strip));
      expect(stripHtml).toContain('href="https://linktr.ee/x"');
      expect(stripHtml).toContain("FR");
      expect(stripHtml).toContain("EN");
      expect(stripHtml).not.toContain("Espace Adhérent.e.s");
    }
  });

  it("drops the strip in the signed-in spaces and puts the language switch under the site name", () => {
    const html = render(false, "/me", { name: "Ana Roy", role: null });
    expect(html).not.toContain('class="strip"');
    expect(html).not.toContain("linktr.ee");
    const navbar = html.slice(html.indexOf('class="navbar"'), html.indexOf("</header>"));
    expect(navbar.indexOf("Les Sportif.ve.s")).toBeLessThan(navbar.indexOf('class="lang"'));
  });

  it("keeps the language switch out of the navbar", () => {
    const html = render(true);
    const navbar = html.slice(html.indexOf('class="navbar"'), html.indexOf("</header>"));
    expect(navbar).not.toContain('class="lang"');
  });

  it("shows the footer with its links on public pages only", () => {
    const html = render(true);
    const footer = html.slice(html.indexOf('<footer class="footer"'));
    expect(footer).toContain('href="/contact"');
    expect(footer).toContain('href="/sign-in"');
    expect(footer).toContain('href="https://linktr.ee/x"');
    expect(footer).toContain('href="https://facebook.com/x"');
    expect(footer).toContain("FR");
    expect(footer).toContain("©");
    expect(render(false)).not.toContain("<footer");
  });

  it("keeps the footer links in English under /en", () => {
    expect(render(true, "/en")).toContain('href="/en/contact"');
  });

  it("shows the sign-out button to a signed-in person, after the name", () => {
    const html = render(false, "/me", { name: "Ana Roy", role: null });
    expect(html).toContain('action="/sign-out"');
    expect(html).toContain("Se déconnecter");
    expect(html.indexOf("Ana Roy")).toBeLessThan(html.indexOf("Se déconnecter"));
    expect(render(false)).not.toContain("sign-out");
  });

  it("shows a menu button and the two buttons on the public navbar", () => {
    const html = render(true);
    expect(html).toMatch(/<button[^>]*class="nav-toggle"[^>]*aria-expanded="false"/);
    const links = html.slice(html.indexOf('<nav class="links"'), html.indexOf("</nav>", html.indexOf('<nav class="links"')));
    expect(links).toContain("Espace Adhérent.e.s");
    expect(links).toContain("Je veux m&#x27;inscrire !");
    expect(links).not.toContain("Linktree");
  });

  it("shows the sign-out button of the navbar as an icon with a name", () => {
    const html = render(true, "/", { name: "Ana Roy", role: null });
    const navbar = html.slice(html.indexOf('class="navbar"'), html.indexOf("</header>"));
    expect(navbar).toMatch(/<button[^>]*class="sign-out"[^>]*aria-label="Se déconnecter"[^>]*data-tip="Se déconnecter"[^>]*><svg/);
    expect(navbar).not.toContain(">Se déconnecter<");
  });

  it("shows only the panel button to a signed-in person on the public navbar", () => {
    const html = render(true, "/", { name: "Ana Roy", role: null });
    const navbar = html.slice(html.indexOf('class="navbar"'), html.indexOf("</header>"));
    expect(navbar).not.toContain("Espace Adhérent.e.s");
    expect(navbar).toContain("Aller à mon espace");
    expect(navbar).toContain("Je veux m&#x27;inscrire !");
    expect(navbar.indexOf("Aller à mon espace")).toBeLessThan(navbar.indexOf('class="sign-out"'));
  });

  it("gives the navbar the initials circle and an icon in the panel button, for phones", () => {
    const html = render(true, "/", { name: "Ana Roy", role: null });
    const navbar = html.slice(html.indexOf('class="navbar"'), html.indexOf("</header>"));
    expect(navbar).toMatch(/<span class="initials" aria-hidden="true">AR<\/span>/);
    expect(navbar).toMatch(/class="button"[^>]*><svg[\s\S]*?<\/svg><span>Aller à mon espace<\/span>/);
  });

  it("shows no public buttons on a signed-in page", () => {
    expect(render(false, "/me", { name: "Ana", role: null })).not.toContain("nav-toggle");
  });
});
