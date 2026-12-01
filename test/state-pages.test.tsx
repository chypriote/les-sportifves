import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { EmptyList } from "../app/components/EmptyList";
import { ErrorPage } from "../app/components/ErrorPage";
import { accessDenied, signInRequired } from "../app/session.server";

const render = (node: React.ReactNode, path = "/") => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: () => node }]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: { headerLinks: [], view: null, identity: null } } }} />);
};

describe("the state pages", () => {
  it("shows Hors-jeu and a way home on a 404", () => {
    const html = render(<ErrorPage status={404} signedIn={false} />);
    expect(html).toContain("Hors-jeu");
    expect(html).toContain("Page introuvable");
    expect(html).toContain(">404<");
    expect(html).toContain('href="/"');
  });

  it("shows the red card with two buttons on a 403", () => {
    const html = render(<ErrorPage status={403} signedIn />);
    expect(html).toContain("Carton rouge");
    expect(html).toContain("Cette page est réservée aux admins");
    expect(html).toContain('href="/me"');
    expect(html).toContain('href="/contact"');
  });

  it("asks a visitor to sign in with a form that posts to /sign-in", () => {
    const html = render(<ErrorPage status={401} signedIn={false} />);
    expect(html).toContain("Entrée adhérents");
    expect(html).toContain("Connecte-toi pour voir cette page.");
    expect(html).toContain('action="/sign-in"');
    expect(html).toContain('name="email"');
    expect(html).toContain("Envoyer le lien de connexion");
  });

  it("speaks English under /en", () => {
    expect(render(<ErrorPage status={404} signedIn={false} />, "/en/nope")).toContain("Page not found");
    expect(render(<ErrorPage status={401} signedIn={false} />, "/en/me")).toContain('action="/en/sign-in"');
  });
});

describe("access errors", () => {
  it("answers 401 to a signed-out person and 403 to a signed-in one", () => {
    expect(signInRequired().status).toBe(401);
    expect(accessDenied(null).status).toBe(401);
    expect(accessDenied("visitor").status).toBe(403);
  });
});

describe("the empty list", () => {
  it("keeps the table header, shows the sentence and offers the first action", () => {
    const html = render(<EmptyList columns={["Nom", "Équipes"]} text="Personne." action={{ to: "/admin/people", label: "Ajouter" }} />);
    expect(html).toContain("<th>Nom</th>");
    expect(html).toContain("<h2>Personne.</h2>");
    expect(html).not.toContain("Cage vide");
    expect(html).toContain('href="/admin/people"');
  });

  it("has no button without an action", () => {
    expect(render(<EmptyList columns={["Nom"]} text="Personne." />)).not.toContain("button");
  });
});
