import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import Draft from "../app/routes/admin-season-draft";

const person = (id: string, over: object = {}) => ({
  personId: id,
  firstName: id,
  surname: "X",
  teamPreference: null,
  gender: null,
  playerLevel: null,
  regularity: null,
  fiveASide: true,
  sevenASide: false,
  previousTeams: [],
  previousFive: [],
  previousSeven: [],
  captainLastSeason: false,
  ...over,
});

const team = (id: string, format: "five" | "seven", playerIds: string[] = []) => ({ id, name: `Team ${id}`, format, kitHome: null, captainIds: [], playerIds });

const render = (pool: object[], teams: object[]) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: Draft as never }]);
  const draft = { id: "2027-28", name: "2027-28" };
  const html = renderToString(
    <Stub
      initialEntries={["/admin/seasons/draft"]}
      hydrationData={{ loaderData: { root: { headerLinks: [], view: "admin", identity: null, draft, pool, teams } } }}
    />,
  ).replaceAll("<!-- -->", "");
  const [, five, seven] = html.split('<details class="draft-step"');
  return { five, seven: seven.split('class="draft-step step-link"')[0] };
};

describe("/admin/seasons/draft", () => {
  it("shows a person only in the steps of their Membership Formats", () => {
    const { five, seven } = render(
      [person("Ada"), person("Bob", { fiveASide: false, sevenASide: true }), person("Cyd", { sevenASide: true }), person("Dan", { fiveASide: false })],
      [team("f1", "five"), team("s1", "seven")],
    );
    expect(five).toContain("Ada X");
    expect(five).not.toContain("Bob X");
    expect(five).toContain("Cyd X");
    expect(seven).not.toContain("Ada X");
    expect(seven).toContain("Bob X");
    expect(seven).toContain("Cyd X");
    expect(five + seven).not.toContain("Dan X");
  });

  it("counts the women, the men, the people and the people with no Team of each Format", () => {
    const { five, seven } = render(
      [
        person("Ada", { gender: "woman" }),
        person("Eve", { gender: "woman" }),
        person("Bob", { gender: "man" }),
        person("Cyd"),
        person("Dan", { gender: "man", fiveASide: false, sevenASide: true }),
      ],
      [team("f1", "five", ["Ada", "Bob"]), team("s1", "seven")],
    );
    const summary = (html: string) => html.split("</summary>")[0];
    expect(summary(five)).toContain("♀ 2");
    expect(summary(five)).toContain("♂ 1");
    expect(summary(five)).toContain("4 au total");
    expect(summary(five)).toContain("2 sans équipe");
    expect(summary(seven)).toContain("♀ 0");
    expect(summary(seven)).toContain("♂ 1");
    expect(summary(seven)).toContain("1 au total");
    expect(summary(seven)).toContain("1 sans équipe");
  });

  it("shows the average Player Level of a Team with one decimal; a player with no level does not count", () => {
    const { five } = render(
      [person("Ada", { playerLevel: 5 }), person("Bob", { playerLevel: 2 }), person("Cyd", { playerLevel: 3 }), person("Dan"), person("Eve")],
      [team("f1", "five", ["Ada", "Bob", "Cyd", "Dan"]), team("f2", "five", ["Eve"])],
    );
    const [, f1, f2] = five.split('class="draft-team"');
    expect(f1).toContain("moy. 3,3");
    expect(f2).not.toContain("moy.");
  });

  it("shows the Player Level as a number and the 5 Régularité pills", () => {
    const { five } = render(
      [
        person("Ada", { playerLevel: 4, regularity: "always" }),
        person("Bob", { regularity: "often" }),
        person("Cyd", { regularity: "half" }),
        person("Dan", { regularity: "sometimes" }),
        person("Eve", { regularity: "rarely" }),
        person("Fay"),
      ],
      [team("f1", "five")],
    );
    expect(five).toContain('<span class="pill neutral" title="4">4</span>');
    expect(five).toContain('<span class="pill reg" title="Tout le temps"><span class="short">Tjs</span>');
    expect(five).toContain('<span class="pill reg" title="Régulièrement"><span class="short">Svt</span>');
    expect(five).toContain('<span class="pill warn reg" title="Une fois sur deux"><span class="short">1/2</span>');
    expect(five).toContain('<span class="pill warn reg" title="De temps en temps"><span class="short">Parf</span>');
    expect(five).toContain('<span class="pill neutral reg" title="Rarement"><span class="short">Rare</span>');
    expect(five).toContain('<span class="reg" title="Pas de réponse">–</span>');
  });

  it("writes the Régularité in full with the text of the HelloAsso form", () => {
    const { five } = render(
      ["always", "often", "half", "sometimes", "rarely"].map((regularity) => person(regularity, { regularity })),
      [team("f1", "five")],
    );
    for (const text of ["Tout le temps", "Régulièrement", "Une fois sur deux", "De temps en temps", "Rarement"]) {
      expect(five).toContain(`<span class="full">${text}</span>`);
    }
  });

  it("marks in the pool a person who plays in a Team of the other Format", () => {
    const { five, seven } = render(
      [person("Ada", { sevenASide: true }), person("Bob", { sevenASide: true })],
      [team("f1", "five"), team("s1", "seven", ["Ada"])],
    );
    const row = (html: string, name: string) => html.split("pool-table")[1].split("<tr").find((r) => r.includes(name))!;
    expect(row(five, "Ada X")).toContain("Foot à 7 : Team s1");
    expect(row(five, "Bob X")).not.toContain("Foot à 7");
    expect(row(seven, "Bob X")).not.toContain("Foot à 5");
  });
});
