import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SectionView } from "../app/components/SectionView";
import { emptyContent, homeVariants, parseDiscount, type Content, type Kind, type Section } from "../app/sections";

const section = (kind: Kind, content: Partial<Content> = {}): Section => ({
  id: kind,
  page: "public",
  position: 0,
  kind,
  content: { ...emptyContent(), ...content },
});
const loc = (fr: string) => ({ fr, en: "" });
const item = (title: string, text = "", image: string | null = null) => ({ title: loc(title), text: loc(text), url: "", image });
const show = (s: Section, variant?: ReturnType<typeof homeVariants>[number]) =>
  renderToString(<SectionView section={s} lang="fr" variant={variant} />);

describe("home variants", () => {
  it("tells the three blocks Sections apart by their order, and gives the join band and the discount table to their kinds", () => {
    const kinds: Kind[] = ["hero", "video", "blocks", "blocks", "buttons", "text", "blocks", "blocks", "press", "faq", "contact_form"];
    expect(homeVariants(kinds.map((k) => section(k)))).toEqual([
      undefined, undefined, "principles", "sports", "join", "discount", "events", undefined, undefined, undefined, undefined,
    ]);
  });
});

describe("discount table", () => {
  const text = "Écrivez-nous à les.sportif.ve.s@gmail.com si vous êtes dans l'un des cas suivants :\n1. Étudiant.e.s : sur justificatif.\n2. RSA : une attestation valide.";

  it("splits the cases, their proofs and the address", () => {
    expect(parseDiscount(text)).toEqual({
      intro: "Écrivez-nous à les.sportif.ve.s@gmail.com si vous êtes dans l'un des cas suivants :",
      email: "les.sportif.ve.s@gmail.com",
      rows: [
        ["Étudiant.e.s", "sur justificatif."],
        ["RSA", "une attestation valide."],
      ],
    });
  });

  it("finds no table in a free text", () => {
    expect(parseDiscount("Un texte libre.").rows).toEqual([]);
  });

  it("is shown as a table with a mail link", () => {
    const html = show(section("text", { title: loc("Tarif réduit"), text: loc(text) }), "discount");
    expect(html).toContain("<table");
    expect(html).toContain("<td>RSA</td>");
    expect(html).toContain("une attestation valide.");
    expect(html).toContain('href="mailto:les.sportif.ve.s@gmail.com"');
  });

  it("falls back to the plain text when there is no case", () => {
    const html = show(section("text", { text: loc("Un texte libre.") }), "discount");
    expect(html).not.toContain("<table");
    expect(html).toContain("Un texte libre.");
  });
});

describe("sports cards", () => {
  it("bolds the labels of a line, not the list items", () => {
    const html = show(section("blocks", { items: [item("Foot", "Durée : 1h de match.\n- en équipe : tu peux inscrire ton équipe")] }), "sports");
    expect(html).toContain("<strong>Durée :</strong> 1h de match.");
    expect(html).not.toContain("<strong>- en équipe");
  });
});

describe("principles", () => {
  it("gives every principle an icon, the one it has or a default", () => {
    const html = show(section("blocks", { items: [item("A"), { ...item("B"), icon: "mars" as const }] }), "principles");
    expect(html.match(/class="icon"/g)).toHaveLength(2);
  });
});

describe("events", () => {
  it("shows the photo of an event next to its text", () => {
    const html = show(section("blocks", { items: [item("Reims", "Tournoi", "sections/reims"), item("Sans photo")] }), "events");
    expect(html).toContain('src="/section-images/sections/reims"');
    expect(html.match(/has-image/g)).toHaveLength(1);
  });
});

describe("press", () => {
  it("shows the quote, then the outlet name", () => {
    const html = show(section("press", { items: [{ ...item("So Foot", "Bravo"), url: "https://sofoot.com/a" }] }));
    expect(html.indexOf("Bravo")).toBeLessThan(html.indexOf("So Foot"));
  });
});

describe("FAQ", () => {
  it("opens the first question only", () => {
    const html = show(section("faq", { items: [item("Un ?", "a"), item("Deux ?", "b")] }));
    expect(html.match(/<details open=""/g)).toHaveLength(1);
    expect(html.indexOf("open")).toBeLessThan(html.indexOf("Un ?"));
  });
});
