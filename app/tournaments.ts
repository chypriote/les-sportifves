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

const FORM_SLUG = /^[a-z0-9][a-z0-9-]*$/;

// The identity (slug) of a HelloAsso event form, read from its link; null when the text is not such a link.
export function formSlugFromLink(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || (url.hostname !== "helloasso.com" && url.hostname !== "www.helloasso.com")) return null;
  const [associations, organization, evenements, slug, ...rest] = url.pathname.split("/").filter(Boolean);
  if (associations !== "associations" || !organization || evenements !== "evenements" || rest.length) return null;
  const clean = (slug ?? "").toLowerCase();
  return FORM_SLUG.test(clean) ? clean : null;
}

export function formLinkFromSlug(organization: string | undefined, slug: string | null): string {
  return slug ? `https://www.helloasso.com/associations/${organization || "-"}/evenements/${slug}` : "";
}

// The three blocks of /tournaments. Dates are YYYY-MM-DD. Next: the first one today or later.
// Last: the latest one before today. Earlier: the others before today, newest first.
export function splitTournaments<T extends { date: string }>(tournaments: T[], today: string): { next: T | null; last: T | null; earlier: T[] } {
  const sorted = [...tournaments].sort((a, b) => a.date.localeCompare(b.date));
  const past = sorted.filter((t) => t.date < today).reverse();
  return { next: sorted.find((t) => t.date >= today) ?? null, last: past[0] ?? null, earlier: past.slice(1) };
}

// The next Tournament: the first scheduled one dated today or later. list is sorted by date.
export function nextTournamentId(list: { id: string; date: string; status: string }[], today: string): string | null {
  return list.find((t) => t.status === "scheduled" && t.date >= today)?.id ?? null;
}
