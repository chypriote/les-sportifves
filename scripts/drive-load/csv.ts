export type CsvRow = { line: number; cells: string[] };

// Reads CSV text: quoted cells, "" for a quote, line breaks inside quotes, "," or ";" between cells.
// Each row keeps the number of its first line in the file. Every cell is trimmed.
export function parseCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let separator = "";
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell.trim());
    rows.push({ line: start, cells });
    cells = [];
    cell = "";
    start = line + 1;
  };
  const source = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === "\n") endRow();
    else if (c === (separator || ",") || (!separator && c === ";")) {
      separator = c;
      cells.push(cell.trim());
      cell = "";
    } else cell += c;
    if (c === "\n") line++;
  }
  if (cell || cells.length) endRow();
  return rows;
}
