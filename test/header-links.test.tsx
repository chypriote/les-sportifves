import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { Layout } from "../app/components/Layout";
import { canSee } from "../app/sections";
import { listLinkedSections, listSections, saveSection } from "../app/sections.server";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

function render(headerLinks: unknown[]) {
  const Stub = createRoutesStub([
    { id: "root", path: "/", Component: () => <Layout>x</Layout> },
  ]);
  return renderToString(<Stub initialEntries={["/"]} hydrationData={{ loaderData: { root: { headerLinks } } }} />);
}

describe("header links", () => {
  it("load as a header Section with the links of the old site menu", async () => {
    const [section] = await listSections(env.DB, "header");
    expect(section.content.buttons.map((b) => b.label.fr)).toEqual([
      "Le blog", "Espace Adhérent.e.s", "Linktree", "Facebook", "Instagram", "Je veux m'inscrire !",
    ]);
    expect(canSee("header", null)).toBe(true);
  });

  it("can be edited by an Admin", async () => {
    const [section] = await listSections(env.DB, "header");
    await saveSection(env.DB, section.id, { ...section.content, buttons: [{ label: { fr: "Blog", en: "" }, url: "https://example.com/" }] });
    const [after] = await listLinkedSections(env.DB, "header", undefined);
    expect(after.content.buttons).toHaveLength(1);
  });

  it("leaves out the join link when the current Season has no form", async () => {
    const [section] = await listLinkedSections(env.DB, "header", undefined);
    expect(section.content.buttons.some((b) => b.join)).toBe(false);
  });

  it("show on every page that uses the Layout", () => {
    const html = render([{ label: { fr: "Le blog", en: "" }, url: "https://example.com/blog" }]);
    expect(html).toMatch(/<a[^>]*href="https:\/\/example.com\/blog"[^>]*>Le blog<\/a>/);
  });

  it("show nothing when there are none", () => {
    expect(render([])).not.toContain("<nav><a");
  });
});
