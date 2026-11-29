import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { PhotoBand } from "../app/components/PhotoBand";
import Contact from "../app/routes/contact";
import SignIn from "../app/routes/sign-in";

const render = (Component: () => React.ReactNode, path: string) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component }]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks: [], view: null, identity: null } } }} />);
};

describe("photo band", () => {
  it("shows the title over the photo and the card after it", () => {
    const html = renderToString(<PhotoBand title="Contact">card</PhotoBand>);
    expect(html).toContain("/header-photo.jpg");
    expect(html).toMatch(/<h1[^>]*>Contact<\/h1>/);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf("card"));
  });

  it("is the header of /contact and /sign-in", () => {
    for (const [Page, path] of [[Contact, "/contact"], [SignIn, "/sign-in"]] as const) {
      const html = render(Page as () => React.ReactNode, path);
      expect(html).toContain('class="photo-band"');
    }
  });
});
