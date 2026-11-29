import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { SectionView } from "../app/components/SectionView";
import { seasons } from "../app/db/schema";
import { emptyContent, parseContent } from "../app/sections";
import { listLinkedSections, listSections } from "../app/sections.server";

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

const buttonForm = (join: boolean, url = "") => {
  const form = new FormData();
  form.set("buttonLabelFr0", "Adhérer");
  if (join) form.set("buttonJoin0", "on");
  form.set("buttonUrl0", url);
  return form;
};

const season = (id: string, slug: string, isCurrent: boolean) =>
  drizzle(env.DB).insert(seasons).values({ id, name: id, startDate: "2026-09-01", endDate: "2027-06-30", isCurrent, helloassoFormSlug: slug });

describe("Join buttons", () => {
  it("lets an Admin mark a button as a join button, with no link", () => {
    const parsed = parseContent("buttons", buttonForm(true), emptyContent());
    expect(parsed).toEqual({ content: expect.objectContaining({ buttons: [{ label: { fr: "Adhérer", en: "" }, url: "", join: true }] }) });
  });

  it("still needs a safe link on an ordinary button", () => {
    expect(parseContent("buttons", buttonForm(false, "javascript:x"), emptyContent())).toEqual({ error: "buttonUrl" });
  });

  it("marks the moved Strikingly buttons", async () => {
    const sections = await listSections(env.DB, "public");
    const joins = sections.flatMap((s) => s.content.buttons).filter((b) => b.join);
    expect(joins).toHaveLength(2);
  });

  it("links join buttons to the form of the current Season, and follows a newly published Season", async () => {
    await season("s1", "adhesion-2026", true);
    const link = async () => (await listLinkedSections(env.DB, "public", "asso"))[0].content.buttons[0].url;
    expect(await link()).toBe("https://www.helloasso.com/associations/asso/adhesions/adhesion-2026");
    await season("s2", "adhesion-2027", false);
    await drizzle(env.DB).update(seasons).set({ isCurrent: false }).where(eq(seasons.id, "s1"));
    await drizzle(env.DB).update(seasons).set({ isCurrent: true }).where(eq(seasons.id, "s2"));
    expect(await link()).toBe("https://www.helloasso.com/associations/asso/adhesions/adhesion-2027");
  });

  it("leaves a join button out when no form is set", async () => {
    await drizzle(env.DB).delete(seasons);
    const sections = await listLinkedSections(env.DB, "public", "asso");
    expect(sections[0].content.buttons).toEqual([]);
    const html = renderToString(<SectionView section={sections[0]} lang="fr" />);
    expect(html).not.toContain("inscrire");
  });
});
