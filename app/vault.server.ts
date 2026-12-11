import { and, asc, desc, eq, inArray, isNotNull, isNull, lt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { people, vaultLogins, vaultReveals, vaultVersions } from "./db/schema";

export type VaultError = "vaultService" | "vaultPassword" | "vaultGone";

export type LoginFields = { service: string; link: string; username: string; password: string; note: string };

const HOUR = 3_600_000;
const THIRTY_DAYS = 30 * 24 * HOUR;

// AES-GCM with the VAULT_KEY Worker secret (32 bytes, base64). The stored text is "iv.cipher", both base64.
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function cryptoKey(key: string | undefined) {
  if (!key) throw new Error("VAULT_KEY is not set");
  return crypto.subtle.importKey("raw", unb64(key), "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encrypt(key: string | undefined, plain: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(key), new TextEncoder().encode(plain));
  return `${b64(iv)}.${b64(new Uint8Array(cipher))}`;
}

async function decrypt(key: string | undefined, stored: string) {
  const [iv, cipher] = stored.split(".");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await cryptoKey(key), unb64(cipher));
  return new TextDecoder().decode(plain);
}

// Every call checks that the acting person is an Admin.
async function requireAdmin(d1: D1Database, actorId: string) {
  const [actor] = await drizzle(d1).select({ isAdmin: people.isAdmin }).from(people).where(eq(people.id, actorId));
  if (!actor?.isAdmin) throw new Response("Forbidden", { status: 403 });
}

const text = (value: string) => value.trim();

// Removes what expired: versions after one hour, deleted Shared Logins (with versions and reveals) after 30 days.
async function purge(d1: D1Database, now: number) {
  const db = drizzle(d1);
  await db.delete(vaultVersions).where(lt(vaultVersions.replacedAt, new Date(now - HOUR).toISOString()));
  const expired = await db
    .select({ id: vaultLogins.id })
    .from(vaultLogins)
    .where(and(isNotNull(vaultLogins.deletedAt), lt(vaultLogins.deletedAt, new Date(now - THIRTY_DAYS).toISOString())));
  const ids = expired.map((l) => l.id);
  if (ids.length === 0) return;
  await db.delete(vaultVersions).where(inArray(vaultVersions.loginId, ids));
  await db.delete(vaultReveals).where(inArray(vaultReveals.loginId, ids));
  await db.delete(vaultLogins).where(inArray(vaultLogins.id, ids));
}

export async function listVault(d1: D1Database, actorId: string) {
  await requireAdmin(d1, actorId);
  const now = Date.now();
  await purge(d1, now);
  const db = drizzle(d1);
  const logins = await db.select().from(vaultLogins).orderBy(asc(vaultLogins.service));
  const reveals = await db.select().from(vaultReveals).orderBy(desc(vaultReveals.at));
  const versions = await db.select({ loginId: vaultVersions.loginId }).from(vaultVersions);
  const names = new Map(
    (await db.select({ id: people.id, firstName: people.firstName, surname: people.surname }).from(people)).map((p) => [p.id, `${p.firstName} ${p.surname}`]),
  );
  const monthStart = new Date(now);
  const month = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), 1)).toISOString();
  const shape = (l: (typeof logins)[number]) => {
    const own = reveals.filter((r) => r.loginId === l.id);
    const lastReveals = [...new Map(own.map((r) => [r.personId, r])).values()].map((r) => ({ name: names.get(r.personId) ?? "", at: r.at }));
    return {
      id: l.id,
      service: l.service,
      link: l.link,
      username: l.username,
      note: l.note,
      changedBy: names.get(l.changedBy) ?? "",
      changedAt: l.changedAt,
      deletedAt: l.deletedAt,
      lastReveals,
      revealsThisMonth: own.filter((r) => r.at >= month).length,
      canRestoreVersion: versions.some((v) => v.loginId === l.id),
    };
  };
  return { logins: logins.filter((l) => !l.deletedAt).map(shape), deleted: logins.filter((l) => l.deletedAt).map(shape) };
}

export async function addLogin(d1: D1Database, key: string | undefined, actorId: string, fields: LoginFields): Promise<{ error?: VaultError }> {
  await requireAdmin(d1, actorId);
  if (!text(fields.service)) return { error: "vaultService" };
  if (!fields.password) return { error: "vaultPassword" };
  await drizzle(d1)
    .insert(vaultLogins)
    .values({
      id: crypto.randomUUID(),
      service: text(fields.service),
      link: text(fields.link),
      username: text(fields.username),
      password: await encrypt(key, fields.password),
      note: text(fields.note),
      changedBy: actorId,
      changedAt: new Date().toISOString(),
    });
  return {};
}

async function find(d1: D1Database, id: string, deleted: boolean) {
  const [login] = await drizzle(d1)
    .select()
    .from(vaultLogins)
    .where(and(eq(vaultLogins.id, id), deleted ? isNotNull(vaultLogins.deletedAt) : isNull(vaultLogins.deletedAt)));
  return login;
}

// Keeps the replaced fields as a version and writes the new ones as a change.
async function change(d1: D1Database, actorId: string, old: typeof vaultLogins.$inferSelect, next: Omit<LoginFields, "password"> & { password: string }) {
  const at = new Date().toISOString();
  await drizzle(d1).batch([
    drizzle(d1)
      .insert(vaultVersions)
      .values({ id: crypto.randomUUID(), loginId: old.id, service: old.service, link: old.link, username: old.username, password: old.password, note: old.note, replacedAt: at }),
    drizzle(d1).update(vaultLogins).set({ ...next, changedBy: actorId, changedAt: at }).where(eq(vaultLogins.id, old.id)),
  ]);
}

// An empty password keeps the current one.
export async function editLogin(d1: D1Database, key: string | undefined, actorId: string, id: string, fields: LoginFields): Promise<{ error?: VaultError }> {
  await requireAdmin(d1, actorId);
  const login = await find(d1, id, false);
  if (!login) return { error: "vaultGone" };
  if (!text(fields.service)) return { error: "vaultService" };
  await change(d1, actorId, login, {
    service: text(fields.service),
    link: text(fields.link),
    username: text(fields.username),
    password: fields.password ? await encrypt(key, fields.password) : login.password,
    note: text(fields.note),
  });
  return {};
}

// Brings back the newest version still within the hour. It is a new change and reveals nothing.
export async function restoreVersion(d1: D1Database, actorId: string, id: string): Promise<{ error?: VaultError }> {
  await requireAdmin(d1, actorId);
  await purge(d1, Date.now());
  const login = await find(d1, id, false);
  const [version] = await drizzle(d1).select().from(vaultVersions).where(eq(vaultVersions.loginId, id)).orderBy(desc(vaultVersions.replacedAt)).limit(1);
  if (!login || !version) return { error: "vaultGone" };
  await drizzle(d1).delete(vaultVersions).where(eq(vaultVersions.id, version.id));
  const { service, link, username, password, note } = version;
  await change(d1, actorId, login, { service, link, username, password, note });
  return {};
}

export async function revealPassword(d1: D1Database, key: string | undefined, actorId: string, id: string): Promise<{ password?: string; error?: VaultError }> {
  await requireAdmin(d1, actorId);
  const login = await find(d1, id, false);
  if (!login) return { error: "vaultGone" };
  const password = await decrypt(key, login.password);
  await drizzle(d1).insert(vaultReveals).values({ id: crypto.randomUUID(), loginId: id, personId: actorId, at: new Date().toISOString() });
  return { password };
}

export async function deleteLogin(d1: D1Database, actorId: string, id: string): Promise<{ error?: VaultError }> {
  await requireAdmin(d1, actorId);
  if (!(await find(d1, id, false))) return { error: "vaultGone" };
  await drizzle(d1).update(vaultLogins).set({ deletedAt: new Date().toISOString() }).where(eq(vaultLogins.id, id));
  return {};
}

export async function restoreDeleted(d1: D1Database, actorId: string, id: string): Promise<{ error?: VaultError }> {
  await requireAdmin(d1, actorId);
  await purge(d1, Date.now());
  if (!(await find(d1, id, true))) return { error: "vaultGone" };
  await drizzle(d1).update(vaultLogins).set({ deletedAt: null }).where(eq(vaultLogins.id, id));
  return {};
}
