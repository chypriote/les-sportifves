// Every Monday from start to end, both included. Dates are YYYY-MM-DD.
export function mondaysBetween(start: string, end: string): string[] {
  const days: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7));
  for (; d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 7)) days.push(d.toISOString().slice(0, 10));
  return days;
}

export type Side = "women" | "men";

// Non-binary women count as women and non-binary men as men.
export function sideOf(gender: string | null): Side | null {
  if (gender === "woman" || gender === "non_binary_woman") return "women";
  if (gender === "man" || gender === "non_binary_man") return "men";
  return null;
}

// Alternates women and men along the order, starting with the first person's side. When one side runs
// out, the rest come from the other. People with no gender come last.
export function pickBalanced<T extends { side: Side | null }>(ordered: T[], n: number): T[] {
  const queues: Record<Side, T[]> = { women: [], men: [] };
  const unknown: T[] = [];
  for (const p of ordered) (p.side ? queues[p.side] : unknown).push(p);
  let turn: Side = ordered.find((p) => p.side)?.side ?? "women";
  const picked: T[] = [];
  while (picked.length < n && (queues.women.length || queues.men.length)) {
    if (!queues[turn].length) turn = turn === "women" ? "men" : "women";
    picked.push(queues[turn].shift()!);
    turn = turn === "women" ? "men" : "women";
  }
  return [...picked, ...unknown].slice(0, n);
}

export function tallySides(sides: (Side | null)[]) {
  return { women: sides.filter((s) => s === "women").length, men: sides.filter((s) => s === "men").length };
}

export type SessionState = "upcoming" | "played" | "cancelled";

// today and date are YYYY-MM-DD. A Session today is still to come.
export function sessionState(s: { date: string; cancelled: boolean }, today: string): SessionState {
  if (s.cancelled) return "cancelled";
  return s.date >= today ? "upcoming" : "played";
}
