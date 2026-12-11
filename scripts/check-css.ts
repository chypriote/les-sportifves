// Fails when app/app.css has unbalanced braces or a rule that starts inside another rule.
// A merge once cut rules in the middle, and every rule after the cut stopped applying.
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/app.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const problems: string[] = [];
let depth = 0;
css.split("\n").forEach((line, i) => {
  // A rule at the left margin must not start while another rule is open (an @media may hold rules, but they are indented).
  if (/^[^\s}].*\{\s*$/.test(line) && depth > 0) problems.push(`line ${i + 1}: "${line.trim()}" starts inside an open rule`);
  for (const char of line) {
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (depth < 0) {
      problems.push(`line ${i + 1}: a "}" closes nothing`);
      depth = 0;
    }
  }
});
if (depth !== 0) problems.push(`${depth} "{" never closed at the end of the file`);
if (problems.length) {
  console.error(`app/app.css is broken:\n${problems.slice(0, 20).join("\n")}`);
  process.exit(1);
}
