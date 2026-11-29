import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../app/auth.server";
import { generate, isWednesday, slotsOn, teamCounts, wednesdaysBetween, type DefaultSlot, type Day, type Game, type SlotChange } from "../app/championnat";
import {
  addChange,
  addSlot,
  generateFixtures,
  getAdminPlan,
  removeSlot,
  resolveSeasonId,
  savePlan,
  visibleFixtures,
} from "../app/championnat.server";
import {
  championnatFixtures,
  championnatPlans,
  championnatSlotChanges,
  championnatSlots,
  fields,
  memberships,
  people,
  seasons,
  session,
  teamPlayers,
  teams,
  user,
  verification,
} from "../app/db/schema";
import { action as adminAction, loader as adminLoader } from "../app/routes/admin-championnat";

const TEAMS = "ABCDEFGH".split("");
const defaults: DefaultSlot[] = [
  { id: "s1", fieldId: "F1", startTime: "20:00" },
  { id: "s2", fieldId: "F1", startTime: "21:00" },
  { id: "s3", fieldId: "F2", startTime: "20:00" },
];
const wednesdays = wednesdaysBetween("2026-09-02", "2027-03-10"); // 28 Wednesdays: 84 games, 3 per pair

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

// Plays the four rules on a result: Byes, Opponents (cycles), Fields, Slots.
function balance(teamIds: string[], games: Game[]) {
  const counts = teamCounts(teamIds, games);
  const dates = [...new Set(games.map((g) => g.date))].sort();
  const playing = (d: string) => new Set(games.filter((g) => g.date === d).flatMap((g) => [g.teamA, g.teamB]));
  let consecutiveByes = 0;
  for (let i = 1; i < dates.length; i++) {
    const [p, q] = [playing(dates[i - 1]), playing(dates[i])];
    consecutiveByes += teamIds.filter((t) => !p.has(t) && !q.has(t)).length;
  }
  let early = 0; // a pair meets again before one of the two has met every other Team as often
  const met = new Map<string, number>();
  const key = (a: string, b: string) => [a, b].sort().join("");
  for (const g of games) {
    const m = met.get(key(g.teamA, g.teamB)) ?? 0;
    const lowest = (t: string) => Math.min(...teamIds.filter((o) => o !== t).map((o) => met.get(key(t, o)) ?? 0));
    if (m > Math.min(lowest(g.teamA), lowest(g.teamB))) early++;
    met.set(key(g.teamA, g.teamB), m + 1);
  }
  const all = [...counts.values()];
  const pairCounts = [...met.values()];
  return {
    consecutiveByes,
    early,
    byeSpread: spread(all.map((c) => c.byes)),
    pairSpread: spread(pairCounts),
    pairsMet: met.size,
    fieldSpread: Math.max(...["F1", "F2"].map((f) => spread(all.map((c) => c.fields[f] ?? 0)))),
    slotSpread: Math.max(...["F1@20:00", "F1@21:00", "F2@20:00"].map((s) => spread(all.map((c) => c.slots[s] ?? 0)))),
  };
}

describe("generating the Championnat Interne Fixtures", () => {
  it("balances the real case: 8 Teams, 3 Slots on 2 Fields", () => {
    const days: Day[] = wednesdays.map((date) => ({ date, slots: slotsOn(date, defaults, []) }));
    const result = generate(TEAMS, days);
    if ("error" in result) throw new Error(result.error);
    expect(result.games).toHaveLength(28 * 3);
    // 6 Teams play, 2 have a Bye, and nobody plays twice on one Wednesday
    for (const d of wednesdays) {
      const who = result.games.filter((g) => g.date === d).flatMap((g) => [g.teamA, g.teamB]);
      expect(new Set(who).size).toBe(6);
    }
    const b = balance(TEAMS, result.games);
    expect(b.consecutiveByes).toBe(0);
    expect(b.byeSpread).toBeLessThanOrEqual(1);
    expect(b.pairsMet).toBe(28); // the 28 pairs all meet once...
    expect(b.pairSpread).toBeLessThanOrEqual(1); // ...then twice, then three times, before any fourth
    // Fields and Slots come last: they only break ties left by Byes and Opponents
    expect(b.fieldSpread).toBeLessThanOrEqual(2);
    expect(b.slotSpread).toBeLessThanOrEqual(2);
  });

  it("keeps two Teams apart until each has met every other Team", () => {
    const days: Day[] = wednesdays.slice(0, 9).map((date) => ({ date, slots: slotsOn(date, defaults, []) }));
    const result = generate(TEAMS, days) as { games: Game[] };
    // 27 games for 28 pairs: at most one pair has to repeat early
    expect(balance(TEAMS, result.games).early).toBeLessThanOrEqual(1);
    expect(balance(TEAMS, result.games).pairsMet).toBeGreaterThanOrEqual(26);
  });

  it("is the same every time for the same input", () => {
    const days: Day[] = wednesdays.map((date) => ({ date, slots: slotsOn(date, defaults, []) }));
    expect(generate(TEAMS, days)).toEqual(generate(TEAMS, days));
  });

  it("applies Slot changes to one Wednesday and still balances", () => {
    const changes: SlotChange[] = [
      { date: wednesdays[3], kind: "remove", slotId: "s2", fieldId: null, startTime: null },
      { date: wednesdays[7], kind: "change", slotId: "s3", fieldId: "F1", startTime: null },
      { date: wednesdays[11], kind: "add", slotId: null, fieldId: "F2", startTime: "21:00" },
    ];
    expect(slotsOn(wednesdays[3], defaults, changes).map((s) => `${s.fieldId}@${s.startTime}`)).toEqual(["F1@20:00", "F2@20:00"]);
    expect(slotsOn(wednesdays[7], defaults, changes).map((s) => s.fieldId)).toEqual(["F1", "F1", "F1"]);
    expect(slotsOn(wednesdays[11], defaults, changes)).toHaveLength(4);
    expect(slotsOn(wednesdays[0], defaults, changes)).toHaveLength(3);

    const days: Day[] = wednesdays.map((date) => ({ date, slots: slotsOn(date, defaults, changes) }));
    const result = generate(TEAMS, days) as { games: Game[] };
    const on = (i: number) => result.games.filter((g) => g.date === wednesdays[i]);
    expect(on(3)).toHaveLength(2); // 4 Teams have a Bye
    expect(on(7).every((g) => g.fieldId === "F1")).toBe(true);
    expect(on(11)).toHaveLength(4); // nobody has a Bye
    const b = balance(TEAMS, result.games);
    expect(b.consecutiveByes).toBe(0);
    expect(b.byeSpread).toBeLessThanOrEqual(1);
    expect(b.pairSpread).toBeLessThanOrEqual(1);
    expect(b.fieldSpread).toBeLessThanOrEqual(2);
    expect(b.slotSpread).toBeLessThanOrEqual(2);
  });

  it("refuses more Slots than the Teams can fill", () => {
    const days: Day[] = [{ date: wednesdays[0], slots: slotsOn(wednesdays[0], defaults, []) }];
    expect(generate(["A", "B", "C", "D", "E"], days)).toEqual({ error: "tooManySlots" });
    expect(generate(["A"], days)).toEqual({ error: "teams" });
  });

  it("knows Wednesdays", () => {
    expect(isWednesday("2026-09-02")).toBe(true);
    expect(isWednesday("2026-09-03")).toBe(false);
    expect(isWednesday("nope")).toBe(false);
    expect(wednesdaysBetween("2026-09-02", "2026-09-16")).toEqual(["2026-09-02", "2026-09-09", "2026-09-16"]);
  });
});

const ORIGIN = "https://example.test";
const db = drizzle(env.DB);
const mailbox: string[] = [];

async function cookieFor(email: string) {
  const auth = createAuth(env, ORIGIN, {
    async send(m) {
      mailbox.push(m.text);
    },
  });
  await auth.api.signInMagicLink({ headers: new Headers({ origin: ORIGIN }), body: { email, callbackURL: "/", errorCallbackURL: "/sign-in" } });
  const url = mailbox.at(-1)!.match(/https?:\/\/\S+/)![0];
  const res = await auth.handler(new Request(url, { headers: { origin: ORIGIN } }));
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function call(fn: unknown, path: string, email: string | null, form?: Record<string, string>) {
  const headers: Record<string, string> = email ? { cookie: await cookieFor(email) } : {};
  let body: FormData | undefined;
  if (form) {
    body = new FormData();
    for (const [k, v] of Object.entries(form)) body.append(k, v);
  }
  const request = new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers, body });
  try {
    return await (fn as (a: never) => unknown)({ request, params: {}, context: {} } as never);
  } catch (e) {
    return e as Response;
  }
}

describe("Championnat Interne Fixtures in the app", () => {
  beforeEach(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    for (const table of [championnatFixtures, championnatSlotChanges, championnatSlots, championnatPlans, teamPlayers, teams, fields, memberships, people, seasons, session, verification, user]) {
      await db.delete(table);
    }
    await db.insert(seasons).values([
      { id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30", isCurrent: true },
      { id: "2027-28", name: "2027-28", startDate: "2027-09-01", endDate: "2028-06-30" },
    ]);
    await db.insert(people).values([
      { id: "boss", firstName: "Boss", surname: "Bureau", email: "boss@example.org", isAdmin: true },
      { id: "ada", firstName: "Ada", surname: "Adherent", email: "ada@example.org" },
    ]);
    await db.insert(memberships).values({ id: "m-ada", personId: "ada", seasonId: "2026-27" });
    await db.insert(fields).values([
      { id: "F1", name: "Terrain 1", address: "a", isUsed: true, fiveASide: true },
      { id: "F2", name: "Terrain 2", address: "b", isUsed: true, fiveASide: true },
      { id: "F7", name: "Grand terrain", address: "c", isUsed: true, sevenASide: true },
    ]);
    await db.insert(teams).values([
      ...TEAMS.map((id) => ({ id: `t${id}`, seasonId: "2026-27", name: `Equipe ${id}`, format: "five" as const })),
      { id: "t7", seasonId: "2026-27", name: "Sept", format: "seven" as const },
    ]);
  });

  async function setUp() {
    expect(await savePlan(env.DB, "2026-27", "2026-09-02", "2026-10-28")).toEqual({});
    expect(await addSlot(env.DB, "2026-27", "F1", "20:00")).toEqual({});
    expect(await addSlot(env.DB, "2026-27", "F1", "21:00")).toEqual({});
    expect(await addSlot(env.DB, "2026-27", "F2", "20:00")).toEqual({});
  }

  it("generates the draft with the 5-a-side Teams only, and again when asked", async () => {
    await setUp();
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ games: 27 });
    const first = await db.select().from(championnatFixtures);
    expect(first).toHaveLength(27);
    expect(first.some((f) => f.teamAId === "t7" || f.teamBId === "t7")).toBe(false);
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ games: 27 });
    expect(await db.select().from(championnatFixtures)).toHaveLength(27);
  });

  it("uses the Slot changes of a Wednesday", async () => {
    await setUp();
    const [slot] = await db.select().from(championnatSlots).where(eq(championnatSlots.startTime, "21:00"));
    expect(await addChange(env.DB, "2026-27", { date: "2026-09-09", kind: "remove", slotId: slot.id, fieldId: "", startTime: "" })).toEqual({});
    await generateFixtures(env.DB, "2026-27");
    const rows = await db.select().from(championnatFixtures);
    expect(rows.filter((r) => r.date === "2026-09-09")).toHaveLength(2);
    expect(rows.filter((r) => r.date === "2026-09-16")).toHaveLength(3);
  });

  it("refuses bad inputs", async () => {
    expect(await savePlan(env.DB, "2026-27", "2026-09-03", "2026-10-28")).toEqual({ error: "championnatDates" });
    expect(await savePlan(env.DB, "2026-27", "2026-10-28", "2026-09-02")).toEqual({ error: "championnatDates" });
    expect(await addSlot(env.DB, "2026-27", "F7", "20:00")).toEqual({ error: "championnatSlot" });
    expect(await addSlot(env.DB, "2026-27", "F1", "8pm")).toEqual({ error: "championnatSlot" });
    expect(await addChange(env.DB, "2026-27", { date: "2026-09-09", kind: "add", slotId: "", fieldId: "F1", startTime: "x" })).toEqual({ error: "championnatChange" });
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ error: "championnatDates" });
    await savePlan(env.DB, "2026-27", "2026-09-02", "2026-10-28");
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ error: "championnatSlot" });
    await addSlot(env.DB, "2026-27", "F1", "20:00");
    await addSlot(env.DB, "2026-27", "F2", "20:00");
    await addSlot(env.DB, "2026-27", "F2", "21:00");
    await db.delete(teams).where(inArray(teams.id, ["tF", "tG", "tH"]));
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ error: "championnatTooManySlots" });
  });

  it("shows Admins the per-Team counts of opponents, Fields, Slots and Byes", async () => {
    await setUp();
    await generateFixtures(env.DB, "2026-27");
    const plan = await getAdminPlan(env.DB, "2026-27");
    expect(plan.counts).toHaveLength(8);
    for (const c of plan.counts) {
      expect(c.byes + Object.values(c.fields).reduce((a, b) => a + b, 0)).toBe(9);
      expect(Object.values(c.opponents).reduce((a, b) => a + b, 0)).toBe(9 - c.byes);
      expect(Object.values(c.slots).reduce((a, b) => a + b, 0)).toBe(9 - c.byes);
    }
  });

  it("hides the draft from Adherents, and stops generating once published", async () => {
    await setUp();
    await generateFixtures(env.DB, "2026-27");
    expect(await visibleFixtures(env.DB, "admin", "2026-27")).toHaveLength(27);
    expect(await visibleFixtures(env.DB, "adherent", "2026-27")).toEqual([]);
    expect(await visibleFixtures(env.DB, "visitor", "2026-27")).toEqual([]);
    expect(await visibleFixtures(env.DB, null, "2026-27")).toEqual([]);
    await db.update(championnatPlans).set({ publishedAt: "2026-09-01T00:00:00Z" });
    expect(await visibleFixtures(env.DB, "adherent", "2026-27")).toHaveLength(27);
    expect(await visibleFixtures(env.DB, "visitor", "2026-27")).toEqual([]);
    expect(await generateFixtures(env.DB, "2026-27")).toEqual({ error: "championnatPublished" });
    expect(await removeSlot(env.DB, "2026-27", "x")).toEqual({ error: "championnatPublished" });
  });

  it("picks the latest Season by default", async () => {
    expect(await resolveSeasonId(env.DB, null)).toBe("2027-28");
    expect(await resolveSeasonId(env.DB, "2026-27")).toBe("2026-27");
    expect(await resolveSeasonId(env.DB, "nope")).toBe("2027-28");
  });

  it("is an Admin page: Adherents and signed-out people cannot reach it", async () => {
    const asAdherent = (await call(adminLoader, "/admin/championnat", "ada@example.org")) as Response;
    expect(asAdherent.status).toBe(403);
    const asAction = (await call(adminAction, "/admin/championnat", "ada@example.org", { intent: "generate", seasonId: "2026-27" })) as Response;
    expect(asAction.status).toBe(403);
    expect(((await call(adminLoader, "/admin/championnat", null)) as Response).status).toBe(302);
    const asAdmin = (await call(adminLoader, "/admin/championnat?season=2026-27", "boss@example.org")) as { plan: { seasonId: string } };
    expect(asAdmin.plan.seasonId).toBe("2026-27");
  });

  it("lets an Admin set it all up and generate through the page action", async () => {
    const post = (form: Record<string, string>) => call(adminAction, "/admin/championnat", "boss@example.org", { seasonId: "2026-27", ...form });
    expect(await post({ intent: "dates", firstDate: "2026-09-02", lastDate: "2026-09-30" })).toEqual({});
    for (const [fieldId, startTime] of [["F1", "20:00"], ["F1", "21:00"], ["F2", "20:00"]]) await post({ intent: "addSlot", fieldId, startTime });
    expect(await post({ intent: "generate" })).toEqual({ games: 15 });
  });
});
