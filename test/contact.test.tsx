import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { SectionView } from "../app/components/SectionView";
import { submitContact, verifyTurnstile } from "../app/contact.server";
import type { Mail, Mailer } from "../app/mail.server";
import { emptyContent, parseContent, publicSection, type Content } from "../app/sections";
import { addSection, listSections, saveSection } from "../app/sections.server";

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

let sent: Mail[];
const mailer: Mailer = { send: async (mail) => void sent.push(mail) };
const turnstile = (success: boolean) => async () => success;

let sectionId: string;
beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.exec("DELETE FROM sections");
  sent = [];
  sectionId = await addSection(env.DB, "public", "contact_form");
  await saveSection(env.DB, sectionId, { ...emptyContent(), recipient: "contact@example.org" });
});

const message = (extra: Record<string, string> = {}) =>
  form({ sectionId, name: "Camille Martin", email: "camille@example.org", message: "Bonjour,\nJe voudrais jouer.", "cf-turnstile-response": "tok", ...extra });
const deps = (ok = true) => ({ db: env.DB, mailer, verify: turnstile(ok) });

describe("sending a message", () => {
  it("emails it in French to the address the Admin set", async () => {
    expect(await submitContact(deps(), message(), "1.2.3.4")).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("contact@example.org");
    expect(sent[0].subject).toBe("Message de Camille Martin via le site");
    expect(sent[0].text).toContain("camille@example.org");
    expect(sent[0].text).toContain("Je voudrais jouer.");
    expect(sent[0].text).toMatch(/Bonjour|Nom/);
  });

  it("keeps line breaks out of the subject", async () => {
    await submitContact(deps(), message({ name: "A\r\nBcc: x@y.fr" }), "ip");
    expect(sent[0].subject).not.toMatch(/[\r\n]/);
  });

  it("does not send when Turnstile refuses", async () => {
    expect(await submitContact(deps(false), message(), "ip")).toBe("spam");
    expect(sent).toHaveLength(0);
  });

  it("does not send without a Turnstile answer", async () => {
    const f = message();
    f.delete("cf-turnstile-response");
    expect(await submitContact({ db: env.DB, mailer, verify: async (token) => token === "tok" }, f, "ip")).toBe("spam");
    expect(sent).toHaveLength(0);
  });

  it.each([
    [{ name: "  " }],
    [{ email: "nope" }],
    [{ message: "" }],
    [{ message: "x".repeat(5001) }],
  ])("refuses an invalid form %o", async (extra) => {
    expect(await submitContact(deps(), message(extra), "ip")).toBe("invalid");
    expect(sent).toHaveLength(0);
  });

  it("refuses an unknown Section or one with no address", async () => {
    expect(await submitContact(deps(), message({ sectionId: "nope" }), "ip")).toBe("unavailable");
    await saveSection(env.DB, sectionId, emptyContent());
    expect(await submitContact(deps(), message(), "ip")).toBe("unavailable");
    expect(sent).toHaveLength(0);
  });

  it("does not store the message", async () => {
    // Compare the rows only: the result also has the query duration, which changes from one run to the next.
    const rows = async () => (await env.DB.prepare("SELECT * FROM sections").all()).results;
    const before = await rows();
    await submitContact(deps(), message(), "ip");
    expect(await rows()).toEqual(before);
    const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
    expect(tables.results.map((t) => t.name).filter((n) => /contact|message/i.test(n))).toEqual([]);
  });
});

describe("Turnstile", () => {
  it("asks Cloudflare to check the answer", async () => {
    let body: URLSearchParams | undefined;
    const fetcher = (async (_url: string, init: RequestInit) => {
      body = init.body as URLSearchParams;
      return Response.json({ success: true });
    }) as unknown as typeof fetch;
    expect(await verifyTurnstile("secret", "tok", "1.2.3.4", fetcher)).toBe(true);
    expect(body?.get("secret")).toBe("secret");
    expect(body?.get("response")).toBe("tok");
    expect(await verifyTurnstile("secret", "", "ip", fetcher)).toBe(false);
    expect(await verifyTurnstile("s", "t", "ip", (async () => Response.json({ success: false })) as unknown as typeof fetch)).toBe(false);
    expect(await verifyTurnstile("s", "t", "ip", (async () => { throw new Error("down"); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe("the contact form Section", () => {
  const none = emptyContent();

  it("needs a valid address from the Admin", () => {
    expect(parseContent("contact_form", form({ titleFr: "Contact", recipient: "contact@example.org" }), none)).toMatchObject({
      content: { title: { fr: "Contact", en: "" }, recipient: "contact@example.org" },
    });
    expect(parseContent("contact_form", form({ recipient: "" }), none)).toEqual({ error: "recipient" });
    expect(parseContent("contact_form", form({ recipient: "not an email" }), none)).toEqual({ error: "recipient" });
  });

  it("never sends the address to the browser", () => {
    const content: Content = { ...none, recipient: "contact@example.org" };
    const section = { id: "s", page: "public" as const, position: 0, kind: "contact_form" as const, content };
    expect(JSON.stringify(publicSection(section))).not.toContain("contact@example.org");
  });

  it("shows name, email, message and Turnstile, in the page language", () => {
    const section = { id: "s1", page: "public" as const, position: 0, kind: "contact_form" as const, content: emptyContent() };
    const fr = renderToString(<SectionView section={section} lang="fr" turnstileSiteKey="site-key" />);
    expect(fr).toMatch(/<form(?=[^>]*method="post")(?=[^>]*action="\/contact")/);
    expect(fr).toContain('name="sectionId" value="s1"');
    expect(fr).toMatch(/name="name"/);
    expect(fr).toMatch(/name="email"[^>]*type="email"|type="email"[^>]*name="email"/);
    expect(fr).toMatch(/<textarea[^>]*name="message"/);
    expect(fr).toContain('data-sitekey="site-key"');
    expect(fr).toContain("challenges.cloudflare.com/turnstile");
    expect(fr).toContain("Envoyer");
    const en = renderToString(<SectionView section={section} lang="en" turnstileSiteKey="site-key" />);
    expect(en).toContain('action="/en/contact"');
    expect(en).toContain("Send");
  });

  it("is listed with the other Sections", async () => {
    expect((await listSections(env.DB, "public"))[0].kind).toBe("contact_form");
  });
});
