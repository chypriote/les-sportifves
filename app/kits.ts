// A kit is the 1 to 3 colours of a jersey, as "#rrggbb". An empty list means "not set".
export type Kit = string[];

// The clean kit, null when not set, or "invalid".
export function parseKit(values: string[], max = 3): Kit | null | "invalid" {
  const clean = values.map((v) => v.trim().toLowerCase());
  if (clean.length > max || clean.some((v) => !/^#[0-9a-f]{6}$/.test(v))) return "invalid";
  return clean.length ? clean : null;
}
