import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedSql } from "../app/db/seed.ts";

const adminEmail = process.env.ADMIN_EMAIL;
if (!adminEmail) {
  console.error("Set ADMIN_EMAIL, for example: ADMIN_EMAIL=you@example.org npm run db:seed");
  process.exit(1);
}
const target = process.argv.includes("--remote") ? "--remote" : "--local";
const file = join(mkdtempSync(join(tmpdir(), "seed-")), "seed.sql");
writeFileSync(file, seedSql(adminEmail, new Date()));
execFileSync("npx", ["wrangler", "d1", "execute", "DB", target, "--file", file], { stdio: "inherit" });
