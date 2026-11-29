export const RULE_TABS = ["association", "foot5", "foot7"] as const;
export type RuleTab = (typeof RULE_TABS)[number];
export type RulebookTab = Exclude<RuleTab, "foot7">;

export const isRuleTab = (value: unknown): value is RuleTab => RULE_TABS.includes(value as RuleTab);
export const isRulebookTab = (value: unknown): value is RulebookTab => value === "association" || value === "foot5";

export type Rule = { number: number; text: string; items: string[]; highlight: boolean };
export type RuleGroup = { letter: string; title: string; rules: Rule[] };
export type Rulebook = { groups: RuleGroup[]; closing: string | null };

// An Admin types the rules as plain text, one line each:
//   "# Title" starts a group, "- text" is a sub-point of the rule above, "! text" is a highlighted rule,
//   "> text" is the closing line, any other line is a rule.
// Groups are lettered and rules numbered in order across the whole text.
export function parseRulebook(text: string): Rulebook {
  const groups: RuleGroup[] = [];
  let closing: string | null = null;
  let count = 0;
  const startGroup = (title: string) => {
    groups.push({ letter: String.fromCharCode(65 + (groups.length % 26)), title, rules: [] });
    return groups[groups.length - 1];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      startGroup(line.replace(/^#+\s*/, ""));
    } else if (line.startsWith(">")) {
      closing = line.replace(/^>\s*/, "");
    } else if (line.startsWith("-")) {
      const last = groups.at(-1)?.rules.at(-1);
      if (last) last.items.push(line.replace(/^-\s*/, ""));
    } else {
      const highlight = line.startsWith("!");
      const group = groups.at(-1) ?? startGroup("");
      group.rules.push({ number: ++count, text: highlight ? line.replace(/^!\s*/, "") : line, items: [], highlight });
    }
  }
  return { groups, closing };
}
