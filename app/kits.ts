// A kit is the 1 to 3 colours of a jersey, as "#rrggbb". An empty list means "not set".
export type Kit = string[];

// The clean kit, null when not set, or "invalid".
export function parseKit(values: string[], max = 3): Kit | null | "invalid" {
  const clean = values.map((v) => v.trim().toLowerCase());
  if (clean.length > max || clean.some((v) => !/^#[0-9a-f]{6}$/.test(v))) return "invalid";
  return clean.length ? clean : null;
}

// Navy or white, whichever reads better on the colour.
export function inkOn(hex: string | undefined): string {
  if (!hex) return "var(--accent-ink)";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#0b2d42" : "#ffffff";
}
