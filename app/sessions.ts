// Every Monday from start to end, both included. Dates are YYYY-MM-DD.
export function mondaysBetween(start: string, end: string): string[] {
  const days: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7));
  for (; d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 7)) days.push(d.toISOString().slice(0, 10));
  return days;
}
