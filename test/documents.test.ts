import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { medicalCertificates, memberships, people } from "../app/db/schema";
import {
  listCertificates,
  listHealth,
  readPersonFile,
  setCertificateNeeded,
  setQuestionnaireReceived,
  uploadCertificate,
  uploadQuestionnaire,
  uploadPhoto,
} from "../app/documents.server";
import { db, resetDb, addSeason, addCurrentSeason, addPerson, addMembership } from "./harness";

const admin = { view: "admin", personId: "ada" } as const;
const mia = { view: "adherent", personId: "mia" } as const;
const lou = { view: "adherent", personId: "lou" } as const;

beforeEach(async () => {
  await resetDb();
  await addSeason({ id: "s0", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
  await addCurrentSeason({ id: "s1", name: "2026-27" });
  await addPerson({ id: "ada", firstName: "Ada", surname: "L", isAdmin: true });
  await addPerson({ id: "mia", firstName: "Mia", surname: "M" });
  await addPerson({ id: "lou", firstName: "Lou", surname: "N" });
  await addMembership("mia", "s1");
  await addMembership("lou", "s1");
});

const file = (type = "image/png", bytes = [1, 2, 3]) => new File([new Uint8Array(bytes)], "f", { type });
const eqId = (id: string) => eq(people.id, id);
const text = async (o: R2ObjectBody) => [...new Uint8Array(await o.arrayBuffer())];

describe("photo", () => {
  it("is one per person; a new one replaces the old one in R2", async () => {
    await uploadPhoto(env.DB, env.FILES, "admin", "mia", file("image/png", [1]));
    const [{ photoKey: first }] = await db.select().from(people).where(eqId("mia"));
    await uploadPhoto(env.DB, env.FILES, "admin", "mia", file("image/jpeg", [2]));
    const [{ photoKey: second }] = await db.select().from(people).where(eqId("mia"));
    expect(second).not.toBe(first);
    expect(await env.FILES.get(first!)).toBeNull();
    expect(await text(await readPersonFile(env.DB, env.FILES, mia, "photo", "mia"))).toEqual([2]);
  });

  it("must be an image of 5 MB at most", async () => {
    expect(await uploadPhoto(env.DB, env.FILES, "admin", "mia", file("application/pdf"))).toEqual({ error: "file" });
    expect(await uploadPhoto(env.DB, env.FILES, "admin", "mia", file("image/png", []))).toEqual({ error: "file" });
    expect(await uploadPhoto(env.DB, env.FILES, "admin", "mia", new File([new Uint8Array(5 * 1024 * 1024 + 1)], "f", { type: "image/png" }))).toEqual({ error: "file" });
  });

  it("is uploaded by an Admin only", async () => {
    for (const view of ["adherent", "visitor", null] as const) {
      await expect(uploadPhoto(env.DB, env.FILES, view, "mia", file())).rejects.toMatchObject({ status: 403 });
    }
  });
});

describe("Medical Certificate", () => {
  it("belongs to one Season and has the validity date the Admin typed", async () => {
    await uploadCertificate(env.DB, env.FILES, "admin", { personId: "mia", seasonId: "s1", validUntil: "2027-05-31", file: file("application/pdf") });
    await uploadCertificate(env.DB, env.FILES, "admin", { personId: "mia", seasonId: "s0", validUntil: "2026-03-01", file: file() });
    expect((await listCertificates(env.DB, "mia")).map((c) => [c.seasonName, c.validUntil])).toEqual([
      ["2025-26", "2026-03-01"],
      ["2026-27", "2027-05-31"],
    ]);
  });

  it("is replaced when uploaded again for the same Season", async () => {
    await uploadCertificate(env.DB, env.FILES, "admin", { personId: "mia", seasonId: "s1", validUntil: "2027-01-01", file: file("image/png", [1]) });
    const [{ r2Key: oldKey }] = await db.select().from(medicalCertificates);
    await uploadCertificate(env.DB, env.FILES, "admin", { personId: "mia", seasonId: "s1", validUntil: "2027-05-31", file: file("image/png", [2]) });
    const list = await listCertificates(env.DB, "mia");
    expect(list).toHaveLength(1);
    expect(list[0].validUntil).toBe("2027-05-31");
    expect(await env.FILES.get(oldKey)).toBeNull();
    expect(await text(await readPersonFile(env.DB, env.FILES, admin, "certificate", list[0].id))).toEqual([2]);
  });

  it("needs a real date, a known Season and a PDF or an image", async () => {
    const base = { personId: "mia", seasonId: "s1", validUntil: "2027-05-31", file: file() };
    expect(await uploadCertificate(env.DB, env.FILES, "admin", { ...base, validUntil: "" })).toEqual({ error: "validUntil" });
    expect(await uploadCertificate(env.DB, env.FILES, "admin", { ...base, validUntil: "2027-02-30" })).toEqual({ error: "validUntil" });
    expect(await uploadCertificate(env.DB, env.FILES, "admin", { ...base, seasonId: "nope" })).toEqual({ error: "season" });
    expect(await uploadCertificate(env.DB, env.FILES, "admin", { ...base, file: file("text/html") })).toEqual({ error: "file" });
    expect(await listCertificates(env.DB, "mia")).toEqual([]);
  });

  it("is uploaded by an Admin only", async () => {
    await expect(
      uploadCertificate(env.DB, env.FILES, "adherent", { personId: "mia", seasonId: "s1", validUntil: "2027-05-31", file: file() }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("who opens a file", () => {
  it("lets Admins open all of them, and an Adherent open their own only", async () => {
    await uploadPhoto(env.DB, env.FILES, "admin", "mia", file());
    await uploadCertificate(env.DB, env.FILES, "admin", { personId: "mia", seasonId: "s1", validUntil: "2027-05-31", file: file() });
    const [cert] = await listCertificates(env.DB, "mia");
    for (const viewer of [admin, mia]) {
      await readPersonFile(env.DB, env.FILES, viewer, "photo", "mia");
      await readPersonFile(env.DB, env.FILES, viewer, "certificate", cert.id);
    }
    await expect(readPersonFile(env.DB, env.FILES, lou, "photo", "mia")).rejects.toMatchObject({ status: 403 });
    await expect(readPersonFile(env.DB, env.FILES, lou, "certificate", cert.id)).rejects.toMatchObject({ status: 403 });
    await expect(readPersonFile(env.DB, env.FILES, { view: "visitor", personId: "mia" }, "photo", "mia")).rejects.toMatchObject({ status: 403 });
  });

  it("answers 404 for a missing file", async () => {
    await expect(readPersonFile(env.DB, env.FILES, admin, "photo", "mia")).rejects.toMatchObject({ status: 404 });
    await expect(readPersonFile(env.DB, env.FILES, admin, "certificate", "nope")).rejects.toMatchObject({ status: 404 });
  });
});

describe("health list", () => {
  const cert = (personId: string, seasonId: string, validUntil: string) =>
    uploadCertificate(env.DB, env.FILES, "admin", { personId, seasonId, validUntil, file: file() });
  const list = () => listHealth(env.DB, "admin", "2026-10-01");
  const row = async (id: string) => (await list()).find((p) => p.id === id)!;

  it("lists every current Adherent, with the e-mail", async () => {
    expect((await list()).map((p) => [p.id, p.email])).toEqual([
      ["mia", "mia@example.org"],
      ["lou", "lou@example.org"],
    ]);
  });

  it("leaves out people with no current Membership or an ended one", async () => {
    await db.update(memberships).set({ endDate: "2026-10-01" });
    expect(await list()).toEqual([]);
  });

  it("follows up an Adherent with no questionnaire, or a needed certificate that is missing", async () => {
    await setQuestionnaireReceived(env.DB, "admin", "m-mia-s1", true);
    await setQuestionnaireReceived(env.DB, "admin", "m-lou-s1", true);
    expect((await list()).map((p) => [p.id, p.toFollowUp])).toEqual([["mia", true], ["lou", true]]);
    await setCertificateNeeded(env.DB, "admin", "m-mia-s1", false);
    expect((await row("mia")).toFollowUp).toBe(false);
    await cert("lou", "s0", "2027-01-01");
    expect((await row("lou")).toFollowUp).toBe(true);
    await cert("lou", "s1", "2026-09-30");
    const lou = await row("lou");
    expect([lou.toFollowUp, lou.certificateId === null]).toEqual([false, false]);
  });

  it("counts not known as needed", async () => {
    expect((await row("mia")).certificateNeeded).toBe(true);
    await setCertificateNeeded(env.DB, "admin", "m-mia-s1", false);
    expect((await row("mia")).certificateNeeded).toBe(false);
  });

  it("marks the questionnaire received with a file; a new file replaces the old one in R2", async () => {
    await uploadQuestionnaire(env.DB, env.FILES, "admin", "m-mia-s1", file("application/pdf", [1]));
    const [{ key: first }] = await db.select({ key: memberships.questionnaireKey }).from(memberships).where(eq(memberships.id, "m-mia-s1"));
    expect(await row("mia")).toMatchObject({ questionnaireReceived: true, hasQuestionnaireFile: true });
    await uploadQuestionnaire(env.DB, env.FILES, "admin", "m-mia-s1", file("image/png", [2]));
    expect(await env.FILES.get(first!)).toBeNull();
    await setQuestionnaireReceived(env.DB, "admin", "m-mia-s1", false);
    expect(await row("mia")).toMatchObject({ questionnaireReceived: false, hasQuestionnaireFile: true });
    await expect(uploadQuestionnaire(env.DB, env.FILES, "admin", "m-mia-s1", file("text/plain"))).resolves.toEqual({ error: "file" });
  });

  it("lets an Adherent open their own questionnaire only", async () => {
    await uploadQuestionnaire(env.DB, env.FILES, "admin", "m-mia-s1", file("application/pdf"));
    await readPersonFile(env.DB, env.FILES, mia, "questionnaire", "m-mia-s1");
    await readPersonFile(env.DB, env.FILES, admin, "questionnaire", "m-mia-s1");
    await expect(readPersonFile(env.DB, env.FILES, lou, "questionnaire", "m-mia-s1")).rejects.toMatchObject({ status: 403 });
  });

  it("is for Admins only, and answers 404 for an unknown Membership", async () => {
    await expect(listHealth(env.DB, "adherent", "2026-10-01")).rejects.toMatchObject({ status: 403 });
    await expect(setQuestionnaireReceived(env.DB, "adherent", "m-mia-s1", true)).rejects.toMatchObject({ status: 403 });
    await expect(setCertificateNeeded(env.DB, "admin", "nope", true)).rejects.toMatchObject({ status: 404 });
  });
});
