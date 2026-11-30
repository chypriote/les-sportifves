export function CopyLinkButton({ label, value, showLabel = false }: { label: string; value?: string; showLabel?: boolean }) {
  return (
    <button type="button" className="secondary icon-button" aria-label={label} title={label} onClick={() => navigator.clipboard.writeText(value ?? window.location.href)}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
      {showLabel && <span className="label">{label}</span>}
    </button>
  );
}
