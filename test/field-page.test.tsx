import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import Field from "../app/routes/field";

const field = { id: "f1", name: "Stade Nord", address: "1 rue du Stade", fiveASide: true, sevenASide: false, descriptionFr: "Synthétique", descriptionEn: null, mapsUrl: "https://maps.app.goo.gl/abc" };
const advice = { id: "s1", nameFr: "Crampons moulés", nameEn: null, textFr: "Pour le synthétique", textEn: null, hasPicture: false };
const pic = { id: "p1", captionFr: "Entrée", captionEn: null };

const render = (data: object, view = "adherent") => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: Field as () => React.ReactNode }]);
  const loaderData = { root: { headerLinks: [], identity: null, view, field, shoeAdvice: advice, guide: [], photos: [], ...data } };
  return renderToString(<Stub initialEntries={["/fields/f1"]} hydrationData={{ loaderData }} />);
};

describe("/fields/:id", () => {
  it("shows the banner, the Infos card and the shoe advice, and no accordion for an empty Field", () => {
    const html = render({});
    expect(html).toContain("‹ Terrains");
    expect(html).toMatch(/pitch-banner[\s\S]*Stade Nord/);
    expect(html).toContain("Foot à 5");
    expect(html).not.toContain("Foot à 7");
    expect(html).toContain("Crampons moulés");
    expect(html).toContain('aria-label="Ouvrir dans Google Maps"');
    expect(html).not.toContain("<details");
    expect(html).not.toContain("Modifier");
  });

  it("shows a folded accordion for the guide and for the photos when they exist", () => {
    const html = render({ guide: [pic], photos: [pic, pic] });
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html).not.toContain("<details open");
    expect(html).toContain("2 photo(s)");
  });

  it("shows Modifier to Admins only", () => {
    expect(render({}, "admin")).toContain("Modifier");
  });
});
