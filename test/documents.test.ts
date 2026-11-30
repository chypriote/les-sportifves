import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { adminNotes, medicalCertificates, memberships, people, seasons } from "../app/db/schema";
import {
  listCertificates,
  listMissingCertificates,
  readPersonFile,
  uploadCertificate,
  uploadPhoto,
} from "../app/documents.server";

const db = drizzle(env.DB);
const admin = { view: "admin", personId: "ada" } as const;
const mia = { view: "adherent", personId: "mia" } as const;
const lou = { view: "adherent", personId: "lou" } as const;

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [medicalCertificates, adminNotes, memberships, people, seasons]) await db.delete(table);
  await db.insert(seasons).values([
    { id: "s0", name: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30", isCurrent: false },
    { id: "s1", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
  ]);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org", isAdmin: true },
    { id: "mia", firstName: "Mia", surname: "M", email: "mia@example.org" },
    { id: "lou", firstName: "Lou", surname: "N", email: "lou@example.org" },
  ]);
  await db.insert(memberships).values([
    { id: "m1", personId: "mia", seasonId: "s1" },
    { id: "m2", personId: "lou", seasonId: "s1" },
  ]);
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

describe("Adherents with no valid Medical Certificate", () => {
  const cert = (personId: string, seasonId: string, validUntil: string) =>
    uploadCertificate(env.DB, env.FILES, "admin", { personId, seasonId, validUntil, file: file() });

  it("lists current Adherents whose certificate is missing, of another Season, or expired", async () => {
    expect((await listMissingCertificates(env.DB, "admin", "2026-10-01")).map((p) => p.id)).toEqual(["mia", "lou"]);
    await cert("mia", "s0", "2027-01-01");
    expect((await listMissingCertificates(env.DB, "admin", "2026-10-01")).map((p) => p.id)).toEqual(["mia", "lou"]);
    await cert("mia", "s1", "2026-09-30");
    expect((await listMissingCertificates(env.DB, "admin", "2026-10-01")).map((p) => p.id)).toEqual(["mia", "lou"]);
    await cert("mia", "s1", "2026-10-01");
    expect((await listMissingCertificates(env.DB, "admin", "2026-10-01")).map((p) => p.id)).toEqual(["lou"]);
  });

  it("gives the e-mail and the date of an expired certificate; saving one removes the person", async () => {
    await cert("mia", "s1", "2026-09-30");
    const list = await listMissingCertificates(env.DB, "admin", "2026-10-01");
    expect(list.map((p) => [p.id, p.email, p.expiredOn, p.seasonId])).toEqual([
      ["mia", "mia@example.org", "2026-09-30", "s1"],
      ["lou", "lou@example.org", null, "s1"],
    ]);
    await cert("lou", "s1", "2027-05-31");
    await cert("mia", "s1", "2027-05-31");
    expect(await listMissingCertificates(env.DB, "admin", "2026-10-01")).toEqual([]);
  });

  it("leaves out people with no current Membership or an ended one", async () => {
    await db.update(memberships).set({ endDate: "2026-10-01" });
    expect(await listMissingCertificates(env.DB, "admin", "2026-10-01")).toEqual([]);
  });

  it("is for Admins only", async () => {
    await expect(listMissingCertificates(env.DB, "adherent", "2026-10-01")).rejects.toMatchObject({ status: 403 });
  });
});
