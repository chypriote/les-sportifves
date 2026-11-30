import { useT } from "../i18n";

// Copies a text to the clipboard. The label names what is copied, for screen readers.
export function CopyButton({ text, label }: { text: string; label: string }) {
  const t = useT();
  const name = `${t("licences.copy")} ${label}`;
  return (
    <button type="button" className="secondary icon-button copy-button" aria-label={name} title={name} onClick={() => navigator.clipboard.writeText(text)}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V6a2 2 0 0 1 2-2h9" />
      </svg>
    </button>
  );
}
