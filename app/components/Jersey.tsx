import type { CSSProperties } from "react";
import type { Format } from "../db/schema";
import type { Kit } from "../kits";

// One drawing: body in colour 1, sleeves in colour 2, chest band in colour 3. Missing colours fall back
// on colour 1. A Team with no colours yet gets a neutral jersey.
export function Jersey({ kit, size = 24 }: { kit: Kit | null; size?: 16 | 24 | 40 | 64 }) {
  const [body, sleeves = body, band = body] = kit?.length ? kit : Array<string>(3).fill("var(--field-line)");
  const edge = { stroke: "rgba(11, 45, 66, 0.3)", strokeWidth: 1 };
  return (
    <svg className="jersey" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" focusable="false">
      <path d="M14 5 3 12l4 9 5-3v17h16V18l5 3 4-9-11-7q-6 4-12 0z" fill={body} {...edge} />
      <path d="M14 5 3 12l4 9 5-3-1-8zM26 5l11 7-4 9-5-3 1-8z" fill={sleeves} {...edge} />
      <rect x="12" y="23" width="16" height="5" fill={band} />
    </svg>
  );
}

// The home jersey, and for a 7-a-side Team a smaller away jersey that overlaps it.
export function Jerseys({ format, home, away, size = 40 }: { format: Format; home: Kit | null; away: Kit | null; size?: 40 | 64 }) {
  return (
    <span className="jerseys">
      <Jersey kit={home} size={size} />
      {format === "seven" && (
        <span className="jersey-away">
          <Jersey kit={away} size={size === 64 ? 40 : 24} />
        </span>
      )}
    </span>
  );
}

// A bar of solid stripes, one per colour of the home kit.
export function kitBar(kit: Kit | null): CSSProperties {
  if (!kit?.length) return { background: "var(--line)" };
  const n = kit.length;
  return { background: `linear-gradient(90deg, ${kit.map((c, i) => `${c} ${(i * 100) / n}% ${((i + 1) * 100) / n}%`).join(", ")})` };
}
