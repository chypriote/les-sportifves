const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// A Membership ends on endDate (exclusive); the Season's last day counts as a day left.
export function proRataCents(
  season: { startDate: string; endDate: string },
  membershipEndDate: string,
  feeCents: number,
): number {
  const total = days(season.startDate, season.endDate) + 1;
  const left = Math.min(Math.max(days(membershipEndDate, season.endDate) + 1, 0), total);
  return Math.round((feeCents * left) / total);
}

export function euros(cents: number): string {
  return (cents / 100).toFixed(2);
}

// A manual Payment can be negative (a reimbursement); an imported one cannot.
export function parseEuros(value: string, negative = false): number | null {
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) && (negative || n >= 0) && value.trim() !== "" ? Math.round(n * 100) : null;
}

export type OwnPayment = {
  id: string;
  seasonId: string;
  seasonName: string;
  seasonStart: string;
  isCurrentSeason: boolean;
  amountCents: number;
  paidAt: string;
  priceName: string | null;
  tournamentDate: string | null;
  manualType: string | null;
  unconfirmed: boolean;
};

export type SeasonPayments = {
  seasonId: string;
  name: string;
  isCurrent: boolean;
  totalCents: number;
  payments: OwnPayment[];
};

// One group per Season: the current Season first, then the past ones, newest first. Payments newest first.
export function groupBySeason(rows: OwnPayment[]): SeasonPayments[] {
  const groups = new Map<string, SeasonPayments & { start: string }>();
  for (const p of [...rows].sort((a, b) => b.paidAt.localeCompare(a.paidAt))) {
    const g = groups.get(p.seasonId) ?? {
      seasonId: p.seasonId,
      name: p.seasonName,
      isCurrent: p.isCurrentSeason,
      totalCents: 0,
      payments: [],
      start: p.seasonStart,
    };
    g.totalCents += p.amountCents;
    g.payments.push(p);
    groups.set(p.seasonId, g);
  }
  return [...groups.values()]
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.start.localeCompare(a.start))
    .map((g) => ({ seasonId: g.seasonId, name: g.name, isCurrent: g.isCurrent, totalCents: g.totalCents, payments: g.payments }));
}
