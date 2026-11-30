import { useLang, type Lang } from "./i18n";

const LOCALES: Record<Lang, string> = { fr: "fr-FR", en: "en-GB" };

// Stored dates are plain YYYY-MM-DD (no time zone); timestamps are UTC ISO strings shown in Paris time.
export function formatDate(lang: Lang, value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDateTime(lang, value);
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

// Day number and short month for a date badge: { day: "17", month: "oct." }.
export function formatBadge(lang: Lang, value: string): { day: string; month: string } {
  const date = new Date(`${value}T00:00:00Z`);
  return { day: String(date.getUTCDate()), month: new Intl.DateTimeFormat(LOCALES[lang], { month: "short", timeZone: "UTC" }).format(date) };
}

export function formatDateTime(lang: Lang, value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(lang, value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(date);
}

// Stored times of day are plain HH:MM (no time zone, no conversion).
export function formatTime(lang: Lang, value: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const hour = match[1]!.padStart(2, "0");
  return lang === "fr" ? `${hour}h${match[2]}` : `${hour}:${match[2]}`;
}

export function useDates(): { date: (value: string) => string; dateTime: (value: string) => string; time: (value: string) => string; badge: (value: string) => { day: string; month: string } } {
  const lang = useLang();
  return { date: (v) => formatDate(lang, v), dateTime: (v) => formatDateTime(lang, v), time: (v) => formatTime(lang, v), badge: (v) => formatBadge(lang, v) };
}
