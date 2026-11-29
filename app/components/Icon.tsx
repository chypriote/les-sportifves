import type { Icon as IconName } from "../sections";

const common = { fill: "none", stroke: "currentColor", strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ICONS: Record<IconName, React.ReactNode> = {
  venus: (
    <>
      <circle cx="48" cy="34" r="25" {...common} />
      <path d="M48 59v29M34 75h28" {...common} />
      <g fill="currentColor">
        <rect x="35" y="33" width="26" height="19" rx="5" />
        <circle cx="39" cy="30" r="4" />
        <circle cx="46" cy="28.5" r="4" />
        <circle cx="53" cy="28.5" r="4" />
        <circle cx="59" cy="30.5" r="3.6" />
        <rect x="30" y="36" width="9" height="12" rx="4.5" />
      </g>
    </>
  ),
  mars: (
    <>
      <circle cx="40" cy="58" r="24" {...common} />
      <path d="M57 41 82 16M60 16h22v22" {...common} />
    </>
  ),
  team: (
    <>
      <circle cx="28" cy="30" r="11" fill="currentColor" />
      <circle cx="68" cy="30" r="11" fill="currentColor" />
      <circle cx="48" cy="26" r="13" fill="currentColor" />
      <path d="M6 70c0-17 9-26 22-26s22 9 22 26zM46 70c0-17 9-26 22-26s22 9 22 26z" fill="currentColor" />
      <path d="M26 82c0-18 10-30 22-30s22 12 22 30z" fill="currentColor" stroke="var(--bg)" strokeWidth="4" />
      <circle cx="72" cy="72" r="18" fill="var(--bg)" />
      <circle cx="72" cy="72" r="14" fill="var(--accent)" />
      <path d="m72 63 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill="var(--bg)" />
    </>
  ),
  player: (
    <>
      <circle cx="58" cy="14" r="9" fill="currentColor" />
      <path d="M54 30 44 54M52 38 32 30M54 36l16 12M44 54 30 70l5 20M44 54l22 10 8 12" {...common} strokeWidth={11} />
      <circle cx="82" cy="82" r="10" fill="var(--accent)" />
    </>
  ),
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 96 96" role="img" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}
