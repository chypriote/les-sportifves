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
