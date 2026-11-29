export type CalendarEvent = {
  uid: string;
  name: string;
  date: string;
  startTime: string | null;
  fieldName: string | null;
  address: string | null;
  url: string | null;
  status?: "CONFIRMED" | "TENTATIVE" | "CANCELLED";
  description?: string | null;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = (s: string) => TIME.test(s);

const compact = (iso: string) => iso.replace(/-/g, "");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

// Paris wall-clock time to a UTC instant; the feed uses UTC so no VTIMEZONE is needed.
export function parisToUtc(date: string, time: string): Date {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    timeZoneName: "longOffset",
  }).formatToParts(new Date(guess));
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(parts.find((p) => p.type === "timeZoneName")?.value ?? "");
  const offset = m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  return new Date(guess - offset * 60_000);
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Lines longer than 75 octets are folded, as RFC 5545 asks.
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

const EVENT_HOURS = 2;

export function buildCalendar(events: CalendarEvent[], now = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sportif.ve.s//Association Calendar//FR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Sportif.ve.s"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@les-sportifves`, `DTSTAMP:${stamp(now)}`);
    if (e.startTime) {
      const start = parisToUtc(e.date, e.startTime);
      lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + EVENT_HOURS * 3_600_000))}`);
    } else {
      const next = new Date(Date.parse(`${e.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      lines.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(next)}`);
    }
    lines.push(`SUMMARY:${escapeText(e.name)}`);
    if (e.fieldName) lines.push(`LOCATION:${escapeText(e.address ? `${e.fieldName}, ${e.address}` : e.fieldName)}`);
    if (e.status) lines.push(`STATUS:${e.status}`);
    const description = e.description ?? e.url;
    if (e.url) lines.push(`URL:${e.url}`);
    if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
