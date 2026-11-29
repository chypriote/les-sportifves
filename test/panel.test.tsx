import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { Layout } from "../app/components/Layout";
import { panelPath } from "../app/panel";

function render(view: string | null, isPublic: boolean, path = "/") {
  const Stub = createRoutesStub([
    { id: "root", path: "*", Component: () => <Layout public={isPublic}>x</Layout> },
  ]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks: [], view } } }} />);
}

describe("panel navigation", () => {
  it("starts an Admin on People, an Adherent on their record, a Visitor on home", () => {
    expect(panelPath("admin", "fr")).toBe("/admin/people");
    expect(panelPath("adherent", "en")).toBe("/en/me");
    expect(panelPath("visitor", "fr")).toBe("/");
    expect(panelPath(null, "en")).toBe("/en");
  });

  it("shows the sidebar to an Adherent on a page outside /admin", () => {
    const html = render("adherent", false, "/payments");
    expect(html).toContain('class="admin-nav');
    expect(html).toContain('href="/me"');
    expect(html).not.toContain('href="/admin/people"');
  });

  it("shows the Admin links in the sidebar to an Admin on any page", () => {
    expect(render("admin", false, "/me")).toContain('href="/admin/people"');
  });

  it("shows no sidebar to a Visitor or a signed-out person", () => {
    expect(render("visitor", false)).not.toContain("admin-nav");
    expect(render(null, false)).not.toContain("admin-nav");
  });

  it("shows a panel button in the navbar of a public page when signed in", () => {
    expect(render("adherent", true)).toMatch(/<a[^>]*class="button"[^>]*href="\/me"/);
    expect(render("admin", true)).toContain('href="/admin/people"');
    expect(render("visitor", true)).not.toContain('class="button"');
    expect(render(null, true)).not.toContain('class="button"');
  });
});
