import { useT } from "../i18n";

// A two-person icon and a number, never the word. The number has a fixed width, so the icons of a list line up.
export function PlayerCount({ count }: { count: number }) {
  const t = useT();
  return (
    <span className="team-count" aria-label={`${t("teams.players")} : ${count}`}>
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="7" cy="7" r="2.5" />
        <circle cx="14" cy="8" r="2" />
        <path d="M2.5 16c0-3 2-4.5 4.5-4.5S11.5 13 11.5 16M12.5 12c2.5-.3 5 .8 5 4" />
      </svg>
      <span className="team-count-number">{count}</span>
    </span>
  );
}
