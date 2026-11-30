export type SlotSpec = { fieldId: string; startTime: string };
export type Day = { date: string; slots: SlotSpec[] };
export type Game = { date: string; fieldId: string; startTime: string; teamA: string; teamB: string };

export type DefaultSlot = SlotSpec & { id: string };
export type SlotChange = {
  date: string;
  kind: "add" | "remove" | "change";
  slotId: string | null;
  fieldId: string | null;
  startTime: string | null;
};

export const slotKey = (s: SlotSpec) => `${s.fieldId}@${s.startTime}`;

export function isWednesday(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(`${date}T00:00:00Z`).getUTCDay() === 3 && !Number.isNaN(Date.parse(date));
}

export function wednesdaysBetween(first: string, last: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${first}T00:00:00Z`); t <= Date.parse(`${last}T00:00:00Z`); t += 7 * 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

// The default Slots of a Wednesday after its changes: a removal drops a default Slot, a change moves it to another Field, an addition is extra.
export function slotsOn(date: string, defaults: DefaultSlot[], changes: SlotChange[]): SlotSpec[] {
  let slots = defaults.map((s) => ({ id: s.id as string | null, fieldId: s.fieldId, startTime: s.startTime }));
  for (const c of changes.filter((x) => x.date === date)) {
    if (c.kind === "remove") slots = slots.filter((s) => s.id !== c.slotId);
    else if (c.kind === "change") slots = slots.map((s) => (s.id === c.slotId && c.fieldId ? { ...s, fieldId: c.fieldId } : s));
    else if (c.fieldId && c.startTime) slots.push({ id: null, fieldId: c.fieldId, startTime: c.startTime });
  }
  return slots
    .map(({ fieldId, startTime }) => ({ fieldId, startTime }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.fieldId.localeCompare(b.fieldId));
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [head, ...rest] = items;
  return [...combinations(rest, size - 1).map((c) => [head, ...c]), ...combinations(rest, size)];
}

function matchings(teams: string[]): [string, string][][] {
  if (teams.length === 0) return [[]];
  const [first, ...rest] = teams;
  return rest.flatMap((other, i) =>
    matchings(rest.filter((_, j) => j !== i)).map((m) => [[first, other] as [string, string], ...m]),
  );
}

// Seeded, so the same input always gives the same Fixtures.
function prng(seed: number) {
  let a = seed * 2654435761 + 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const ATTEMPTS = 12;

// Returns the games, or an error when a Wednesday has more Slots than the Teams can fill.
// One pass is greedy and cannot see ahead, so it is repeated with other tie-breaks and the best balance wins.
export function generate(teamIds: string[], days: Day[]): { games: Game[] } | { error: "teams" | "tooManySlots" } {
  const n = teamIds.length;
  if (n < 2) return { error: "teams" };
  if (days.some((d) => d.slots.length * 2 > n)) return { error: "tooManySlots" };
  let best: { games: Game[]; score: number[] } | null = null;
  for (let seed = 0; seed < ATTEMPTS; seed++) {
    const games = pass(teamIds, days, seed);
    const score = imbalance(teamIds, games);
    if (!best || firstDifference(score, best.score) < 0) best = { games, score };
    if (score.every((v) => v === 0)) break;
  }
  return { games: best!.games };
}

function firstDifference(a: number[], b: number[]): number {
  const i = a.findIndex((v, k) => v !== b[k]);
  return i < 0 ? 0 : a[i] - b[i];
}

// Smaller is better, compared in the order of the rules: Byes, early rematches, Opponents, Fields, Slots.
function imbalance(teamIds: string[], games: Game[]): number[] {
  const counts = teamCounts(teamIds, games);
  const spread = (xs: number[]) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
  const all = [...counts.values()];
  const keys = (pick: (c: TeamCounts) => Record<string, number>) => [...new Set(all.flatMap((c) => Object.keys(pick(c))))];
  const worst = (pick: (c: TeamCounts) => Record<string, number>) => Math.max(0, ...keys(pick).map((k) => spread(all.map((c) => pick(c)[k] ?? 0))));
  const met = new Map<string, number>();
  let early = 0;
  for (const g of games) {
    const m = met.get(pairKey(g.teamA, g.teamB)) ?? 0;
    const lowest = (t: string) => Math.min(...teamIds.filter((o) => o !== t).map((o) => met.get(pairKey(t, o)) ?? 0));
    if (m > Math.min(lowest(g.teamA), lowest(g.teamB))) early++;
    met.set(pairKey(g.teamA, g.teamB), m + 1);
  }
  return [spread(all.map((c) => c.byes)), early, spread([...met.values()]), worst((c) => c.fields), worst((c) => c.slots)];
}

function pass(teamIds: string[], days: Day[], seed: number): Game[] {
  const n = teamIds.length;
  const random = prng(seed);

  const byes = new Map(teamIds.map((t) => [t, 0]));
  const meets = new Map<string, number>();
  const fieldCount = new Map<string, number>();
  const slotCount = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  let lastByes = new Set<string>();
  const games: Game[] = [];

  for (const day of days) {
    const k = day.slots.length;
    if (k === 0) continue;
    const need = n - 2 * k;

    // Byes first: the fewest so far, never the Teams that had one on the previous played Wednesday.
    let byeSets: string[][];
    if (need === 0) byeSets = [[]];
    else {
      const rested = teamIds.filter((t) => lastByes.has(t));
      const pool = teamIds.filter((t) => !lastByes.has(t)).sort((a, b) => byes.get(a)! - byes.get(b)!);
      if (pool.length < need) {
        const forced = rested.sort((a, b) => byes.get(a)! - byes.get(b)!).slice(0, need - pool.length);
        byeSets = [[...pool, ...forced]];
      } else {
        const edge = byes.get(pool[need - 1])!;
        const sure = pool.filter((t) => byes.get(t)! < edge);
        const tied = pool.filter((t) => byes.get(t)! === edge);
        byeSets = combinations(tied, need - sure.length).map((c) => [...sure, ...c]);
      }
    }

    // Opponents: a pair should meet again only once each Team has met every other Team as often.
    const lowest = new Map(
      teamIds.map((a) => [a, Math.min(...teamIds.filter((b) => b !== a).map((b) => meets.get(pairKey(a, b)) ?? 0))]),
    );
    const pairCost = ([a, b]: [string, string]) => {
      const m = meets.get(pairKey(a, b)) ?? 0;
      return (m > lowest.get(a)! || m > lowest.get(b)! ? 1_000_000 : 0) + m * m;
    };
    let best = Infinity;
    let candidates: { bye: string[]; pairs: [string, string][] }[] = [];
    for (const bye of byeSets) {
      for (const pairs of matchings(teamIds.filter((t) => !bye.includes(t)))) {
        const cost = pairs.reduce((sum, p) => sum + pairCost(p), 0);
        if (cost < best) {
          best = cost;
          candidates = [];
        }
        if (cost === best) candidates.push({ bye, pairs });
      }
    }

    if (seed > 0) candidates.sort(() => random() - 0.5);

    // Fields, then Slots: give each pair the Slot that its Teams have used least.
    let bestCost = Infinity;
    let chosen: { bye: string[]; order: number[]; pairs: [string, string][] } | null = null;
    for (const c of candidates) {
      const cost = (pi: number, si: number) => {
        const s = day.slots[si];
        return c.pairs[pi].reduce(
          (sum, t) => sum + (fieldCount.get(`${t}#${s.fieldId}`) ?? 0) * 1_000_000 + (slotCount.get(`${t}#${slotKey(s)}`) ?? 0),
          0,
        );
      };
      const order: number[] = [];
      const search = (pi: number, total: number) => {
        if (total >= bestCost) return;
        if (pi === c.pairs.length) {
          bestCost = total;
          chosen = { bye: c.bye, order: [...order], pairs: c.pairs };
          return;
        }
        for (let si = 0; si < day.slots.length; si++) {
          if (order.includes(si)) continue;
          order.push(si);
          search(pi + 1, total + cost(pi, si));
          order.pop();
        }
      };
      search(0, 0);
    }
    const pick = chosen as { bye: string[]; order: number[]; pairs: [string, string][] } | null;
    if (!pick) continue;
    pick.pairs.forEach(([a, b], pi) => {
      const s = day.slots[pick.order[pi]];
      const [teamA, teamB] = teamIds.indexOf(a) < teamIds.indexOf(b) ? [a, b] : [b, a];
      games.push({ date: day.date, fieldId: s.fieldId, startTime: s.startTime, teamA, teamB });
      bump(meets, pairKey(a, b));
      for (const t of [a, b]) {
        bump(fieldCount, `${t}#${s.fieldId}`);
        bump(slotCount, `${t}#${slotKey(s)}`);
      }
    });
    for (const t of pick.bye) byes.set(t, byes.get(t)! + 1);
    lastByes = new Set(pick.bye);
  }
  return games;
}

export type TeamCounts = {
  opponents: Record<string, number>;
  fields: Record<string, number>;
  slots: Record<string, number>;
  byes: number;
};

// A Bye is a Wednesday with Fixtures on which the Team plays none.
export function teamCounts(teamIds: string[], games: Game[]): Map<string, TeamCounts> {
  const counts = new Map<string, TeamCounts>(teamIds.map((t) => [t, { opponents: {}, fields: {}, slots: {}, byes: 0 }]));
  const add = (r: Record<string, number>, k: string) => (r[k] = (r[k] ?? 0) + 1);
  const playing = new Map<string, Set<string>>();
  for (const g of games) {
    for (const [t, o] of [[g.teamA, g.teamB], [g.teamB, g.teamA]]) {
      const c = counts.get(t);
      if (!c) continue;
      add(c.opponents, o);
      add(c.fields, g.fieldId);
      add(c.slots, slotKey(g));
    }
    playing.set(g.date, (playing.get(g.date) ?? new Set()).add(g.teamA).add(g.teamB));
  }
  for (const who of playing.values()) for (const [t, c] of counts) if (!who.has(t)) c.byes++;
  return counts;
}

export type Imbalance = "byes" | "opponents" | "fields" | "slots";

const spreadOf = (values: number[]) => (values.length ? Math.max(...values) - Math.min(...values) : 0);

// Warns when Teams differ by more than one on a count, in the order of the priorities.
export function imbalances(teamIds: string[], games: Game[]): Imbalance[] {
  const counts = teamCounts(teamIds, games);
  const all = [...counts.values()];
  const perKey = (pick: (c: TeamCounts) => Record<string, number>, keys: string[]) =>
    keys.some((k) => spreadOf(all.map((c) => pick(c)[k] ?? 0)) > 1);
  const keysOf = (pick: (c: TeamCounts) => Record<string, number>) => [...new Set(all.flatMap((c) => Object.keys(pick(c))))];
  const out: Imbalance[] = [];
  if (spreadOf(all.map((c) => c.byes)) > 1) out.push("byes");
  const opponentsUneven = teamIds.some((t) => spreadOf(teamIds.filter((o) => o !== t).map((o) => counts.get(t)!.opponents[o] ?? 0)) > 1);
  if (opponentsUneven) out.push("opponents");
  if (perKey((c) => c.fields, keysOf((c) => c.fields))) out.push("fields");
  if (perKey((c) => c.slots, keysOf((c) => c.slots))) out.push("slots");
  return out;
}

// The Wednesdays with Fixtures on which the Team plays none.
export function byeDates(teamId: string, games: Game[]): string[] {
  const dates = [...new Set(games.map((g) => g.date))].sort();
  return dates.filter((d) => !games.some((g) => g.date === d && (g.teamA === teamId || g.teamB === teamId)));
}

export type DayView = { date: string; cancelled: boolean; fields: { fieldId: string; games: (Game & { id: string })[] }[]; byes: string[] };

// One entry per Wednesday, in date order. Games are grouped by Field (the Field with the earliest game first), then by time.
// A cancelled Wednesday has no game and no Bye.
export function buildDays(games: (Game & { id: string })[], cancelled: string[], teamIds: string[]): DayView[] {
  const dates = [...new Set([...games.map((g) => g.date), ...cancelled])].sort();
  return dates.map((date) => {
    if (cancelled.includes(date)) return { date, cancelled: true, fields: [], byes: [] };
    const day = games.filter((g) => g.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime) || a.fieldId.localeCompare(b.fieldId));
    const fieldIds = [...new Set(day.map((g) => g.fieldId))];
    const playing = new Set(day.flatMap((g) => [g.teamA, g.teamB]));
    return {
      date,
      cancelled: false,
      fields: fieldIds.map((fieldId) => ({ fieldId, games: day.filter((g) => g.fieldId === fieldId) })),
      byes: teamIds.filter((id) => !playing.has(id)),
    };
  });
}
