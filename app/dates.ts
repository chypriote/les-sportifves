import { useLang, type Lang } from "./i18n";

const LOCALES: Record<Lang, string> = { fr: "fr-FR", en: "en-GB" };

// Stored dates are plain YYYY-MM-DD (no time zone); timestamps are UTC ISO strings shown in Paris time.
export function formatDate(lang: Lang, value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDateTime(lang, value);
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

export function formatDateTime(lang: Lang, value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(lang, value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(date);
}

export function useDates(): { date: (value: string) => string; dateTime: (value: string) => string } {
  const lang = useLang();
  return { date: (v) => formatDate(lang, v), dateTime: (v) => formatDateTime(lang, v) };
}
