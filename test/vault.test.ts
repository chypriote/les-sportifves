import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { people, session, user, vaultLogins, vaultReveals, vaultVersions, verification } from "../app/db/schema";
import { loader, action } from "../app/routes/admin-vault";
import { addLogin, deleteLogin, editLogin, listVault, restoreDeleted, restoreVersion, revealPassword } from "../app/vault.server";

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const KEY = env.VAULT_KEY;
const fields = { service: "OVH Cloud", link: "https://ovh.example", username: "bureau", password: "s3cret", note: "domain" };

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [vaultReveals, vaultVersions, vaultLogins, people, session, verification, user]) await db.delete(table);
  await db.insert(people).values([
    { id: "ada", firstName: "Ada", surname: "L", email: "ada@example.org", isAdmin: true },
    { id: "bob", firstName: "Bob", surname: "B", email: "bob@example.org", isAdmin: true },
    { id: "member", firstName: "Mia", surname: "M", email: "mia@example.org" },
  ]);
});

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
async function oneId() {
  await addLogin(env.DB, KEY, "ada", fields);
  return (await db.select().from(vaultLogins))[0].id;
}

describe("Vault", () => {
  it("lists a Shared Login without its password and stores the password encrypted", async () => {
    expect(await addLogin(env.DB, KEY, "ada", fields)).toEqual({});
    const list = await listVault(env.DB, "bob");
    expect(list.logins).toMatchObject([{ service: "OVH Cloud", link: "https://ovh.example", username: "bureau", note: "domain", changedBy: "Ada L" }]);
    expect(JSON.stringify(list)).not.toContain("s3cret");
    expect((await db.select().from(vaultLogins))[0].password).not.toContain("s3cret");
  });

  it("refuses an empty service or password on add", async () => {
    expect(await addLogin(env.DB, KEY, "ada", { ...fields, service: " " })).toEqual({ error: "vaultService" });
    expect(await addLogin(env.DB, KEY, "ada", { ...fields, password: "" })).toEqual({ error: "vaultPassword" });
  });

  it("reveals the password that was added and logs who and when", async () => {
    const id = await oneId();
    expect(await revealPassword(env.DB, KEY, "bob", id)).toEqual({ password: "s3cret" });
    await revealPassword(env.DB, KEY, "bob", id);
    await revealPassword(env.DB, KEY, "ada", id);
    const [login] = (await listVault(env.DB, "ada")).logins;
    expect(login.revealsThisMonth).toBe(3);
    expect(login.lastReveals.map((r) => r.name).sort()).toEqual(["Ada L", "Bob B"]);
    expect(Date.now() - Date.parse(login.lastReveals[0].at)).toBeLessThan(10_000);
  });

  it("edits any field, keeps the password when the field is empty, and records the change", async () => {
    const id = await oneId();
    expect(await editLogin(env.DB, KEY, "bob", id, { ...fields, password: "", username: "new" })).toEqual({});
    const [login] = (await listVault(env.DB, "ada")).logins;
    expect(login).toMatchObject({ username: "new", changedBy: "Bob B" });
    expect((await revealPassword(env.DB, KEY, "ada", id)).password).toBe("s3cret");
    await editLogin(env.DB, KEY, "bob", id, { ...fields, password: "other" });
    expect((await revealPassword(env.DB, KEY, "ada", id)).password).toBe("other");
  });

  it("restores the previous version within one hour, as a new change that reveals nothing", async () => {
    const id = await oneId();
    await editLogin(env.DB, KEY, "bob", id, { ...fields, password: "other", username: "new" });
    expect(await restoreVersion(env.DB, "ada", id)).toEqual({});
    const [login] = (await listVault(env.DB, "ada")).logins;
    expect(login).toMatchObject({ username: "bureau", changedBy: "Ada L" });
    expect(await db.select().from(vaultReveals)).toHaveLength(0);
    expect((await revealPassword(env.DB, KEY, "ada", id)).password).toBe("s3cret");
  });

  it("refuses to restore after one hour and removes the old version", async () => {
    const id = await oneId();
    await editLogin(env.DB, KEY, "bob", id, { ...fields, username: "new" });
    await db.update(vaultVersions).set({ replacedAt: ago(HOUR + 60_000) });
    expect(await restoreVersion(env.DB, "ada", id)).toEqual({ error: "vaultGone" });
    expect(await db.select().from(vaultVersions)).toHaveLength(0);
    expect((await listVault(env.DB, "ada")).logins[0].username).toBe("new");
  });

  it("hides a deleted Shared Login, which cannot be revealed, and restores it with its log", async () => {
    const id = await oneId();
    await revealPassword(env.DB, KEY, "ada", id);
    await deleteLogin(env.DB, "ada", id);
    let list = await listVault(env.DB, "bob");
    expect(list.logins).toHaveLength(0);
    expect(list.deleted).toHaveLength(1);
    expect(await revealPassword(env.DB, KEY, "bob", id)).toEqual({ error: "vaultGone" });
    expect(await restoreDeleted(env.DB, "bob", id)).toEqual({});
    list = await listVault(env.DB, "bob");
    expect(list.logins[0].revealsThisMonth).toBe(1);
  });

  it("removes a Shared Login deleted more than 30 days ago, with its versions and log, when an Admin opens the Vault", async () => {
    const id = await oneId();
    await revealPassword(env.DB, KEY, "ada", id);
    await editLogin(env.DB, KEY, "ada", id, { ...fields, username: "new" });
    await deleteLogin(env.DB, "ada", id);
    await db.update(vaultLogins).set({ deletedAt: ago(30 * DAY + 60_000) }).where(eq(vaultLogins.id, id));
    expect((await listVault(env.DB, "bob")).deleted).toHaveLength(0);
    expect(await db.select().from(vaultLogins)).toHaveLength(0);
    expect(await db.select().from(vaultVersions)).toHaveLength(0);
    expect(await db.select().from(vaultReveals)).toHaveLength(0);
  });

  it("refuses every call from a person who is not an Admin", async () => {
    const id = await oneId();
    const refused = async (fn: () => Promise<unknown>) => ((await fn().catch((e) => e)) as Response).status;
    expect(await refused(() => listVault(env.DB, "member"))).toBe(403);
    expect(await refused(() => addLogin(env.DB, KEY, "member", fields))).toBe(403);
    expect(await refused(() => editLogin(env.DB, KEY, "member", id, fields))).toBe(403);
    expect(await refused(() => revealPassword(env.DB, KEY, "member", id))).toBe(403);
    expect(await refused(() => restoreVersion(env.DB, "member", id))).toBe(403);
    expect(await refused(() => deleteLogin(env.DB, "member", id))).toBe(403);
    expect(await refused(() => restoreDeleted(env.DB, "member", id))).toBe(403);
    expect(await db.select().from(vaultReveals)).toHaveLength(0);
  });
});

describe("Vault routes", () => {
  async function cookieFor(email: string) {
    const mailbox: string[] = [];
    const auth = createAuth(env, ORIGIN, {
      async send(m) {
        mailbox.push(m.text);
      },
    });
    await auth.api.signInMagicLink({ headers: new Headers({ origin: ORIGIN }), body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" } });
    const res = await auth.handler(new Request(mailbox[0].match(/https?:\/\/\S+/)![0], { headers: { origin: ORIGIN } }));
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const call = async (kind: "loader" | "action", cookie: string, intent?: string) => {
    const form = new FormData();
    if (intent) form.set("intent", intent);
    try {
      return await ({ loader, action })[kind]({
        request: new Request(`${ORIGIN}/admin/vault`, { method: kind === "action" ? "POST" : "GET", headers: cookie ? { cookie } : {}, body: kind === "action" ? form : undefined }),
        params: {},
        context: {},
      } as never);
    } catch (e) {
      return e as Response;
    }
  };

  it("are open to Admins only", async () => {
    await oneId();
    for (const email of ["mia@example.org", "nobody@example.org"]) {
      const cookie = await cookieFor(email);
      expect(((await call("loader", cookie)) as Response).status).toBe(403);
      expect(((await call("action", cookie, "add")) as Response).status).toBe(403);
    }
    expect(((await call("loader", "")) as Response).status).toBe(401);
    expect(((await call("action", "", "add")) as Response).status).toBe(401);
    const page = (await call("loader", await cookieFor("bob@example.org"))) as { logins: unknown[] };
    expect(page.logins).toHaveLength(1);
  });
});
