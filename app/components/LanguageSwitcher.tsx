import { Link } from "react-router";
import { localePath, useLang, useT, type Lang } from "../i18n";

const LANGS: { lang: Lang; label: string }[] = [
  { lang: "fr", label: "FR" },
  { lang: "en", label: "EN" },
];

export function LanguageSwitcher() {
  const current = useLang();
  const t = useT();
  return (
    <nav className="lang" aria-label={t("lang.label")}>
      {LANGS.map(({ lang, label }, i) => (
        <span key={lang}>
          {i > 0 && " | "}
          <Link to={localePath(lang)} aria-current={lang === current ? "page" : undefined}>
            {label}
          </Link>
        </span>
      ))}
    </nav>
  );
}
