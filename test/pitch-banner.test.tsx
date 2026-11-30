import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { PitchBanner } from "../app/components/PitchBanner";
import Adherent from "../app/routes/adherent";
import Adherents from "../app/routes/adherents";

const render = (Component: () => React.ReactNode, path: string, data: object) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component }]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks: [], view: null, identity: null, ...data } } }} />);
};

describe("pitch banner", () => {
  it("shows the page title and nothing else", () => {
    const html = renderToString(<PitchBanner title="Adhérent.e.s" />);
    expect(html).toContain('class="pitch-banner"');
    expect(html).toMatch(/<h1[^>]*>Adhérent\.e\.s<\/h1>/);
  });

  it("shows buttons on the right when given, with a label to hide on phone", () => {
    const html = renderToString(<PitchBanner title="Règlement" actions={<button type="button"><span className="label">Copier</span></button>} />);
    expect(html).toContain('class="pitch-banner-actions"');
    expect(html).toContain('class="label"');
  });

  it("is the header of /adherents and /adherent", () => {
    const pages = [
      [Adherents, "/adherents", { full: false, rows: [] }],
      [Adherent, "/adherent", { sections: [], admin: false, turnstileSiteKey: "" }],
    ] as const;
    for (const [Page, path, data] of pages) {
      const html = render(Page as () => React.ReactNode, path, data);
      expect(html).toContain('class="pitch-banner"');
      expect(html.match(/<h1/g)).toHaveLength(1);
    }
  });
});
