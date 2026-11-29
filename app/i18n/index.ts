import { useLocation } from "react-router";
import { en } from "./en";
import { fr, type MessageKey } from "./fr";

export type Lang = "fr" | "en";

type Texts<K extends string> = { fr: Record<K, string>; en: Partial<Record<K, string>> };

export function translate<K extends string>(lang: Lang, texts: Texts<K>, key: K): string {
  return localized(lang, texts.fr[key], texts.en[key]);
}

// For texts that Admins type: English is optional and falls back to French.
export function localized(lang: Lang, fr: string, en?: string | null): string {
  return (lang === "en" && en?.trim() ? en : undefined) ?? fr;
}

export function prefixFor(lang: Lang): string {
  return lang === "en" ? "/en" : "";
}

export function langFromPath(pathname: string): Lang {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "fr";
}

export function localePath(lang: Lang): string {
  return lang === "en" ? "/en" : "/";
}

export function useLang(): Lang {
  return langFromPath(useLocation().pathname);
}

export function useT(): (key: MessageKey) => string {
  const lang = useLang();
  return (key) => translate(lang, { fr, en }, key);
}
