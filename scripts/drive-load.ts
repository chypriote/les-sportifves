// The one-time Drive load: reads the CSV files of the folder drive-csv, plans every write, then writes once.
// npm run drive:load (local database), npm run drive:load -- --remote (production).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DriveLoadStop, driveLoad, FILES, STATE_SQL, type DriveState } from "./drive-load/plan.ts";

const FOLDER = "drive-csv";
const target = process.argv.includes("--remote") ? "--remote" : "--local";
// On Windows npx is npx.cmd, which needs a shell.
const windows = process.platform === "win32";
const quoted = (value: string) => (windows ? `"${value}"` : value);

function wrangler(args: string[], stdio: "inherit" | "pipe") {
  return execFileSync("npx", ["wrangler", "d1", "execute", "DB", target, ...args], { stdio: ["inherit", stdio, "inherit"], shell: windows, encoding: "utf8" });
}

try {
  const files: Record<string, string> = {};
  for (const name of FILES) if (existsSync(join(FOLDER, name))) files[name] = readFileSync(join(FOLDER, name), "utf8");
  const absent = FILES.filter((name) => !(name in files));
  if (absent.length) console.log(`Not in ${FOLDER}, not loaded: ${absent.join(", ")}`);
  const state = {} as Record<string, unknown[]>;
  for (const [name, sql] of Object.entries(STATE_SQL)) state[name] = JSON.parse(wrangler(["--json", "--command", quoted(sql)], "pipe"))[0].results;
  const statements = driveLoad(files, state as DriveState);
  if (statements.length) {
    const file = join(mkdtempSync(join(tmpdir(), "drive-load-")), "load.sql");
    writeFileSync(file, statements.join("\n"));
    wrangler(["--file", quoted(file)], "inherit");
  }
  console.log(`Drive load done (${target.slice(2)}): ${statements.length} statements.`);
} catch (error) {
  if (!(error instanceof DriveLoadStop)) throw error;
  console.error(`Drive load stopped, nothing was written: ${error.message}`);
  process.exit(1);
}
