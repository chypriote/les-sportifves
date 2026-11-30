// Reads the pages of the FSGT website (footfsgtidf.org). Pure: no database, no fetch.

export type FsgtSide = { id: string | null; name: string };

export type FsgtLine =
  | { kind: "rest"; journee: number; date: string; team: FsgtSide }
  | {
      kind: "game";
      journee: number;
      date: string;
      home: FsgtSide;
      away: FsgtSide;
      // Only the live page gives a time and a Field, and only for a game not played yet.
      time: string | null;
      fieldName: string | null;
      fieldAddress: string | null;
      score: { home: number; away: number } | null;
      forfeit: "home" | "away" | null;
      postponed: boolean;
    };

export type FsgtPage = { title: string; lines: FsgtLine[] };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
      if (dec) return String.fromCodePoint(Number(dec));
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      return ENTITIES[String(name).toLowerCase()] ?? all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

// "08/10/2026" (live page) or "09-10-2025" (archive page) to "2026-10-08".
function isoDate(cell: string): string | null {
  const m = /(\d{2})[/-](\d{2})[/-](\d{4})/.exec(cell);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

function side(cell: string): FsgtSide {
  const id = /annuaire\.php\?e=(\d+)/.exec(cell)?.[1] ?? null;
  return { id, name: text(cell) };
}

const isRest = (s: FsgtSide) => s.name.toUpperCase() === "EXEMPT" || s.id === "999";

// "Choisy n°1 A - 21h00", "La Courneuve - n°2B - 20h - 93 La Courneuve", "Porte d Auteuil A – 21h30".
function parseField(value: string): { name: string; time: string; address: string | null } | null {
  const m = /^(.*?)\s*[-–]\s*(\d{1,2})h(\d{2})?\s*(?:[-–]\s*(.*))?$/.exec(value);
  if (!m || !m[1]) return null;
  return { name: m[1].trim(), time: `${m[2].padStart(2, "0")}:${m[3] ?? "00"}`, address: m[4]?.trim() || null };
}

// "5 - 7", "0F - 5" (the left side forfeited), "5 - 0F". A "P" mark counts as a plain score.
function parseScore(value: string): { home: number; away: number; forfeit: "home" | "away" | null } | null {
  const m = /^(\d+)([FP]?)\s*-\s*(\d+)([FP]?)$/.exec(value);
  if (!m) return null;
  return { home: Number(m[1]), away: Number(m[3]), forfeit: m[2] === "F" ? "home" : m[4] === "F" ? "away" : null };
}

// The calendar page (ids on team links) or the archive page (names only). Null when no line is readable.
export function parseFsgtPage(html: string): FsgtPage | null {
  const title = text(/<strong>([\s\S]*?)<\/strong>/.exec(html)?.[1] ?? "");
  const lines: FsgtLine[] = [];
  let journee = 0;
  const pieces = /JOURNEE\s+N[^0-9<]{0,8}(\d+)|<table[^>]*id="AutoNumber1"[^>]*>[\s\S]*?<\/table>/gi;
  for (const piece of html.matchAll(pieces)) {
    if (piece[1]) {
      journee = Number(piece[1]);
      continue;
    }
    const cells = [...piece[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    if (cells.length < 6 || !journee) continue;
    const date = isoDate(text(cells[1]));
    if (!date) continue;
    const home = side(cells[2]);
    const away = side(cells[4]);
    if (!home.name || !away.name) continue;
    if (isRest(home) || isRest(away)) {
      if (!(isRest(home) && isRest(away))) lines.push({ kind: "rest", journee, date, team: isRest(home) ? away : home });
      continue;
    }
    const last = text(cells[5]);
    const score = parseScore(last);
    const field = score ? null : parseField(last);
    lines.push({
      kind: "game",
      journee,
      date,
      home,
      away,
      time: field?.time ?? null,
      fieldName: field?.name ?? null,
      fieldAddress: field?.address ?? null,
      score: score ? { home: score.home, away: score.away } : null,
      forfeit: score?.forfeit ?? null,
      postponed: /^report/i.test(last),
    });
  }
  return lines.length ? { title, lines } : null;
}

// The key of a name in the relation table: its scope and the name in lower case.
export const aliasKey = (scope: "team" | "field", name: string) => `${scope}:name:${name.toLowerCase().replace(/\s+/g, " ").trim()}`;

export const fsgtUrl = (group: string, isPast: boolean) =>
  `https://www.footfsgtidf.org/${isPast ? "archive_cal.php" : "calendriers.php"}?g=${encodeURIComponent(group)}`;
