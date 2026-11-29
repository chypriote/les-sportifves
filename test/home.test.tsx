import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { en } from "../app/i18n/en";
import { fr } from "../app/i18n/fr";
import Home from "../app/routes/home";

function render(path: string) {
  const Stub = createRoutesStub([
    { path: "/", Component: Home },
    { path: "/en", Component: Home },
  ]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { "0": { view: null, sections: [] }, "1": { view: null, sections: [] } } }} />);
}

describe("placeholder Public Page", () => {
  it("is in French at /", () => {
    const html = render("/");
    expect(html).toContain(fr["home.title"]);
    expect(html).not.toContain(en["home.title"]);
  });

  it("is in English at /en", () => {
    const html = render("/en");
    expect(html).toContain(en["home.title"]);
    expect(html).not.toContain(fr["home.title"]);
  });

  it("has a FR | EN switcher that links to the other language", () => {
    const fromFr = render("/");
    expect(fromFr).toMatch(/<a[^>]*href="\/en"[^>]*>EN<\/a>/);
    expect(fromFr).toMatch(/<a[^>]*aria-current="page"[^>]*>FR<\/a>/);
    const fromEn = render("/en");
    expect(fromEn).toMatch(/<a[^>]*href="\/"[^>]*>FR<\/a>/);
  });
});
