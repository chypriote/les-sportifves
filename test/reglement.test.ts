import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { memberships, people, ruleDocuments, rulebooks, seasons, session, user, verification } from "../app/db/schema";
import { action as adminAction, loader as adminLoader } from "../app/routes/admin-reglement";
import { loader as documentLoader } from "../app/routes/rule-document";
import { action as pageAction, loader as pageLoader } from "../app/routes/reglement";
import { addRuleDocument, getRulebook, listRuleDocuments, removeRuleDocument, saveRulebook } from "../app/rules.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const pdf = (type = "application/pdf", bytes = [1, 2, 3]) => new File([new Uint8Array(bytes)], "a.pdf", { type });

describe("Règlement", () => {
  const mailbox: string[] = [];
  async function cookieFor(email: string | null) {
    if (!email) return "";
    const auth = createAuth(env, ORIGIN, {
      async send(m) {
        mailbox.push(m.text);
      },
    });
    await auth.api.signInMagicLink({
      headers: new Headers({ origin: ORIGIN }),
      body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" },
    });
    const url = mailbox.at(-1)!.match(/https?:\/\/\S+/)![0];
    const res = await auth.handler(new Request(url, { headers: { origin: ORIGIN } }));
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const call = async (fn: unknown, path: string, cookie: string, params: Record<string, string> = {}, body?: FormData) => {
    const request = new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers: cookie ? { cookie } : {}, body });
    try {
      return await (fn as (a: never) => unknown)({ request, params, context: {} } as never);
    } catch (e) {
      return e as Response;
    }
  };
  const post = (fields: Record<string, string | File>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    return form;
  };

  beforeEach(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    for (const table of [ruleDocuments, rulebooks, memberships, people, seasons, session, verification, user]) await db.delete(table);
    await db.insert(seasons).values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true });
    await db.insert(people).values([
      { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org" },
      { id: "old", firstName: "Old", surname: "T", email: "old@example.org" },
      { id: "boss", firstName: "Boss", surname: "B", email: "boss@example.org", isAdmin: true },
    ]);
    await db.insert(memberships).values({ id: "m1", personId: "ada", seasonId: "2026-27" });
  });

  it("opens for an Adherent and an Admin and sends a signed-out person and a Visitor to sign-in", async () => {
    const out = (await call(pageLoader, "/reglement", "")) as Response;
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("/sign-in");
    const visitor = (await call(pageLoader, "/reglement", await cookieFor("old@example.org"))) as Response;
    expect(visitor.status).toBe(302);
    expect(visitor.headers.get("location")).toBe("/sign-in");
    for (const email of ["ada@example.org", "boss@example.org"]) {
      expect(await call(pageLoader, "/reglement", await cookieFor(email))).toMatchObject({ tab: "association" });
    }
  });

  it("shows the tab asked for, and the association tab for an unknown one", async () => {
    const cookie = await cookieFor("ada@example.org");
    expect(await call(pageLoader, "/reglement?tab=foot5", cookie)).toMatchObject({ tab: "foot5", rulebook: { textFr: "" } });
    expect(await call(pageLoader, "/reglement?tab=foot7", cookie)).toMatchObject({ tab: "foot7", rulebook: null });
    expect(await call(pageLoader, "/reglement?tab=nope", cookie)).toMatchObject({ tab: "association" });
  });

  it("keeps the text of each tab, with English optional", async () => {
    await saveRulebook(env.DB, "admin", "association", { textFr: " # A\nRègle ", textEn: "" });
    await saveRulebook(env.DB, "admin", "association", { textFr: "# A\nRègle 1", textEn: "Rule 1" });
    await saveRulebook(env.DB, "admin", "foot5", { textFr: "# B\nAutre", textEn: "" });
    expect(await getRulebook(env.DB, "adherent", "association")).toEqual({ textFr: "# A\nRègle 1", textEn: "Rule 1" });
    expect(await getRulebook(env.DB, "adherent", "foot5")).toEqual({ textFr: "# B\nAutre", textEn: "" });
  });

  it("lets only an Admin edit the rules", async () => {
    await expect(saveRulebook(env.DB, "adherent", "foot5", { textFr: "x", textEn: "" })).rejects.toMatchObject({ status: 403 });
    const adherent = await cookieFor("ada@example.org");
    expect(((await call(adminLoader, "/admin/reglement", adherent)) as Response).status).toBe(403);
    const admin = await cookieFor("boss@example.org");
    const res = (await call(adminAction, "/admin/reglement?tab=foot5", admin, {}, post({ textFr: "# A\nHello", textEn: "" }))) as Response;
    expect(res.headers.get("location")).toBe("/reglement?tab=foot5");
    expect(await call(adminLoader, "/admin/reglement?tab=foot5", admin)).toMatchObject({ tab: "foot5", textFr: "# A\nHello" });
  });

  it("lists, serves and removes foot à 7 documents", async () => {
    expect(await addRuleDocument(env.DB, env.FILES, "admin", { name: "Règlement FSGT", file: pdf() })).toEqual({});
    const [doc] = await listRuleDocuments(env.DB, "adherent");
    expect(doc.name).toBe("Règlement FSGT");
    const res = (await call(documentLoader, `/reglement/documents/${doc.id}`, await cookieFor("ada@example.org"), { id: doc.id })) as Response;
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(((await call(documentLoader, "/reglement/documents/x", await cookieFor("old@example.org"), { id: doc.id })) as Response).status).toBe(403);
    await removeRuleDocument(env.DB, env.FILES, "admin", doc.id);
    expect(await listRuleDocuments(env.DB, "adherent")).toEqual([]);
    expect(((await call(documentLoader, "/x", await cookieFor("ada@example.org"), { id: doc.id })) as Response).status).toBe(404);
  });

  it("refuses a document without a name or that is not a PDF, and refuses non-Admins", async () => {
    expect(await addRuleDocument(env.DB, env.FILES, "admin", { name: " ", file: pdf() })).toEqual({ error: "name" });
    expect(await addRuleDocument(env.DB, env.FILES, "admin", { name: "x", file: pdf("image/png") })).toEqual({ error: "file" });
    expect(await addRuleDocument(env.DB, env.FILES, "admin", { name: "x", file: null })).toEqual({ error: "file" });
    await expect(addRuleDocument(env.DB, env.FILES, "adherent", { name: "x", file: pdf() })).rejects.toMatchObject({ status: 403 });
    await expect(removeRuleDocument(env.DB, env.FILES, "adherent", "x")).rejects.toMatchObject({ status: 403 });
    const adherent = await cookieFor("ada@example.org");
    const res = (await call(pageAction, "/reglement?tab=foot7", adherent, {}, post({ name: "x", file: pdf() }))) as Response;
    expect(res.status).toBe(403);
    expect(await listRuleDocuments(env.DB, "adherent")).toEqual([]);
  });
});
