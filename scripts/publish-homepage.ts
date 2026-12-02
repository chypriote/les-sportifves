import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { imagesOf, type Content } from "../app/sections.ts";

// Copies the homepage Sections (pages "public" and "header") and their pictures from the local environment to production.
// Production Sections of these pages are replaced. Uses your own wrangler login.
const BUCKET = "les-sportifves-files";
const dir = mkdtempSync(join(tmpdir(), "homepage-"));
// On Windows npx is npx.cmd, which needs a shell.
const windows = process.platform === "win32";
const quote = (value: string) => (windows ? `"${value}"` : value);
const wrangler = (...args: string[]) =>
  execFileSync("npx", ["wrangler", ...args.map(quote)], { encoding: "utf8", shell: windows, stdio: ["inherit", "pipe", "inherit"] });
const sql = (value: string | number) => (typeof value === "number" ? String(value) : `'${value.replaceAll("'", "''")}'`);

type Row = { id: string; page: string; position: number; kind: string; content: string };
const query = "SELECT id, page, position, kind, content FROM sections WHERE page IN ('public', 'header') ORDER BY page, position";
const [{ results }] = JSON.parse(wrangler("d1", "execute", "DB", "--local", "--json", "--command", query)) as [{ results: Row[] }];
if (results.length === 0) {
  console.error("No local Sections found. Run this from the folder where you ran `npm run dev`.");
  process.exit(1);
}

const keys = [...new Set(results.flatMap((row) => imagesOf(JSON.parse(row.content) as Content)))];
const types: [string, string][] = [
  ["ffd8ff", "image/jpeg"],
  ["89504e47", "image/png"],
  ["47494638", "image/gif"],
  ["52494646", "image/webp"],
];
for (const [i, key] of keys.entries()) {
  const file = join(dir, `picture-${i}`);
  wrangler("r2", "object", "get", `${BUCKET}/${key}`, "--local", "--file", file);
  const head = readFileSync(file).subarray(0, 4).toString("hex");
  const type = types.find(([magic]) => head.startsWith(magic))?.[1] ?? "application/octet-stream";
  wrangler("r2", "object", "put", `${BUCKET}/${key}`, "--remote", "--file", file, "--content-type", type);
  console.log(`Picture ${i + 1}/${keys.length}: ${key}`);
}

const statements = [
  "DELETE FROM sections WHERE page IN ('public', 'header');",
  ...results.map(
    (r) =>
      `INSERT INTO sections (id, page, position, kind, content) VALUES (${sql(r.id)}, ${sql(r.page)}, ${r.position}, ${sql(r.kind)}, ${sql(r.content)});`,
  ),
];
const file = join(dir, "sections.sql");
writeFileSync(file, statements.join("\n"));
wrangler("d1", "execute", "DB", "--remote", "--file", file);
console.log(`Done: ${results.length} Sections and ${keys.length} pictures copied to production.`);
