// A people icon and a number, never the word (DESIGN.md "Count"). `label` is read by screen readers.
export function PeopleCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="people-count" aria-label={`${label} : ${count}`}>
      <svg className="icon-count" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="7" cy="7" r="2.5" />
        <circle cx="14" cy="8" r="2" />
        <path d="M2.5 16c0-3 2-4.5 4.5-4.5S11.5 13 11.5 16M12.5 12c2.5-.3 5 .8 5 4" />
      </svg>
      {count}
    </span>
  );
}
