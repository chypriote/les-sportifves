// First Sunday of every month that has one inside [startDate, endDate]. Dates are YYYY-MM-DD, read as UTC.
export function firstSundays(startDate: string, endDate: string): { month: string; date: string }[] {
  const out: { month: string; date: string }[] = [];
  const end = Date.parse(endDate);
  const start = new Date(startDate);
  let year = start.getUTCFullYear();
  let monthIndex = start.getUTCMonth();
  for (;;) {
    const first = new Date(Date.UTC(year, monthIndex, 1));
    const date = new Date(Date.UTC(year, monthIndex, 1 + ((7 - first.getUTCDay()) % 7)));
    if (date.getTime() > end) return out;
    const iso = date.toISOString().slice(0, 10);
    if (iso >= startDate) out.push({ month: iso.slice(0, 7), date: iso });
    if (++monthIndex > 11) {
      monthIndex = 0;
      year++;
    }
  }
}
