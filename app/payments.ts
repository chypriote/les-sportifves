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

export function parseEuros(value: string): number | null {
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 && value.trim() !== "" ? Math.round(n * 100) : null;
}
