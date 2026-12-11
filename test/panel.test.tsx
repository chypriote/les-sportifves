import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { Layout } from "../app/components/Layout";
import { panelPath, spaceFor } from "../app/panel";

function render(view: string | null, isPublic: boolean, path = "/", identity: unknown = null) {
  const Stub = createRoutesStub([
    { id: "root", path: "*", Component: () => <Layout public={isPublic}>x</Layout> },
  ]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks: [], view, identity } } }} />);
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

  it("tells the space from the path", () => {
    expect(spaceFor("/admin/people")).toBe("admin");
    expect(spaceFor("/en/admin/teams")).toBe("admin");
    expect(spaceFor("/me")).toBe("me");
    expect(spaceFor("/en/adherents")).toBe("me");
  });

  it("shows an Admin one space at a time, with a switch", () => {
    const mine = render("admin", false, "/me");
    expect(mine).toContain('class="space-switch"');
    expect(mine).toContain('href="/payments"');
    expect(mine).not.toContain('href="/admin/payments"');
    const admin = render("admin", false, "/admin/people");
    expect(admin).toContain('href="/admin/payments"');
    expect(admin).not.toContain('href="/payments"');
  });

  it("shows no switch to an Adherent", () => {
    expect(render("adherent", false, "/me")).not.toContain("space-switch");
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

  it("shows only the links the person has access to", () => {
    const at = (nav: unknown) => render("adherent", false, "/me", { name: "Ana", role: null, nav });
    const none = at({ licences: false, calendarFive: false, calendarSeven: false, sessions: false });
    expect(none).not.toContain('href="/licences"');
    expect(none).not.toContain('href="/admin/lundi"');
    expect(none).not.toContain('href="/calendrier-foot-5"');
    expect(none).not.toContain("foot à 7");
    expect(none).not.toContain('href="/calendrier-foot-7"');
    const both = at({ licences: true, calendarFive: true, calendarSeven: true, sessions: true });
    expect(both).toContain('href="/admin/lundi"');
    expect(both).toContain('href="/licences"');
    expect(both).toContain('href="/calendrier-foot-5"');
    expect(both).toContain("Calendrier foot à 5");
    expect(both).toContain('href="/calendrier-foot-7"');
  });

  it("shows the name and the role label under it", () => {
    const who = (role: unknown) => render("adherent", false, "/me", { name: "Ana Roy", role });
    expect(who({ kind: "admin" })).toContain("<span>Admin</span>");
    expect(who({ kind: "free" })).toContain("<span>Adhérent libre</span>");
    const captain = who({ kind: "captain", teams: [{ format: "five", name: "Aigles" }, { format: "seven", name: "Condors" }] });
    expect(captain).toContain("Ana Roy");
    expect(captain).toContain("Capitaine 5 · Aigles");
    expect(captain).toContain("Capitaine 7 · Condors");
    expect(who(null)).toContain("<strong>Ana Roy</strong></div>");
    expect(render("adherent", false, "/me")).not.toContain('class="who"');
  });
});
