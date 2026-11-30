import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import Fields from "../app/routes/fields";

const field = (id: string, over: object = {}) => ({
  id,
  name: `Stade ${id}`,
  address: "1 rue du Stade",
  isUsed: true,
  fiveASide: true,
  sevenASide: false,
  mapsUrl: "https://maps.app.goo.gl/x",
  coverId: null,
  ...over,
});

const render = (view: string, fields: object[]) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: Fields as never }]);
  return renderToString(
    <Stub initialEntries={["/fields"]} hydrationData={{ loaderData: { root: { headerLinks: [], view, identity: null, fields } } }} />,
  );
};

describe("/fields", () => {
  it("shows a card per Field with its pills and a link to its page", () => {
    const html = render("adherent", [field("a", { sevenASide: true }), field("b", { mapsUrl: null, fiveASide: false, sevenASide: true })]);
    expect(html).toContain("pitch-banner");
    expect(html).toContain('href="/fields/a"');
    expect(html).toContain('href="/fields/b"');
    expect(html.match(/class="field-card"/g)).toHaveLength(2);
    expect(html).toContain("Foot à 5");
    expect(html).toContain("Foot à 7");
    expect(html.match(/class="field-maps"/g)).toHaveLength(1);
  });

  it("keeps the order it is given", () => {
    const html = render("adherent", [field("b"), field("a")]);
    expect(html.indexOf("Stade b")).toBeLessThan(html.indexOf("Stade a"));
  });

  it("shows the handle and the button to Admins only", () => {
    expect(render("admin", [field("a")])).toContain('class="grip"');
    expect(render("admin", [field("a")])).toContain('href="/fields/new"');
    const adherent = render("adherent", [field("a")]);
    expect(adherent).not.toContain('class="grip"');
    expect(adherent).not.toContain("/fields/new");
  });
});

describe("/fields card link", () => {
  it("has its own class, apart from the muted Field link of /tournaments", () => {
    expect(render("adherent", [field("a")])).toContain('class="field-card-link"');
  });
});
