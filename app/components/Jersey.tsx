// One drawing: body in colour 1, sleeves in colour 2, chest band in colour 3. Neutral grey when no colour is set.
const NEUTRAL = "#c9d3d8";

export type JerseySize = 16 | 24 | 40;

export function Jersey({ kit, size = 24 }: { kit: string[] | null; size?: JerseySize }) {
  const body = kit?.[0] ?? NEUTRAL;
  const sleeves = kit?.[1] ?? body;
  const band = kit?.[2];
  return (
    <svg className="jersey" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z" fill={body} stroke="rgba(0,0,0,.25)" strokeWidth="1" />
      <path d="M8 3 2 6l2 6 3-1V5Z M16 3l6 3-2 6-3-1V5Z" fill={sleeves} />
      {band && <rect x="7" y="13" width="10" height="3" fill={band} />}
    </svg>
  );
}
