import { useT } from "../i18n";

// A ball icon and a number, never the word.
export function PlayerCount({ count }: { count: number }) {
  const t = useT();
  return (
    <span className="team-count" aria-label={`${t("teams.players")} : ${count}`}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="8" r="6.5" />
        <path d="m8 4.8 2.6 1.9-1 3H6.4l-1-3z" fill="currentColor" />
      </svg>
      {count}
    </span>
  );
}
