import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { action as adminAction, loader as adminLoader } from "../app/routes/admin-reglement";
import { loader as documentLoader } from "../app/routes/rule-document";
import { action as pageAction, loader as pageLoader } from "../app/routes/reglement";
import { addRuleDocument, getRulebook, listRuleDocuments, removeRuleDocument, saveRulebook } from "../app/rules.server";
import { resetDb, addCurrentSeason, addPerson, addMembership, cookieFor, formData, callLoader } from "./harness";

const pdf = (type = "application/pdf", bytes = [1, 2, 3]) => new File([new Uint8Array(bytes)], "a.pdf", { type });

describe("Règlement", () => {
  const call = (fn: unknown, path: string, cookie: string, params: Record<string, string> = {}, body?: FormData) => callLoader(fn, { path, cookie, params }, body);
  const post = formData;

  beforeEach(async () => {
    await resetDb();
    await addCurrentSeason();
    await addPerson({ id: "ada", firstName: "Ada", surname: "L" });
    await addPerson({ id: "old", firstName: "Old", surname: "T" });
    await addPerson({ id: "boss", firstName: "Boss", surname: "B", isAdmin: true });
    await addMembership("ada", "2026-27");
  });

  it("opens for an Adherent and an Admin and answers 401 to a signed-out person and 403 to a Visitor", async () => {
    const out = (await call(pageLoader, "/reglement", "")) as Response;
    expect(out.status).toBe(401);
    const visitor = (await call(pageLoader, "/reglement", await cookieFor("old@example.org"))) as Response;
    expect(visitor.status).toBe(403);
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
