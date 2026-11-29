import { describe, expect, it } from "vitest";
import { parseRulebook } from "../app/rules";

describe("parseRulebook", () => {
  it("letters the groups and numbers the rules in order across groups", () => {
    const book = parseRulebook("# Adapted\nParity\nSelf-refereeing\n# Health\nWarm up");
    expect(book.groups.map((g) => [g.letter, g.title, g.rules.map((r) => r.number)])).toEqual([
      ["A", "Adapted", [1, 2]],
      ["B", "Health", [3]],
    ]);
  });

  it("keeps sub-points with their rule, marks highlighted rules and reads the closing line", () => {
    const book = parseRulebook("# A\nFirst\n- one\n- two\n! Unbalanced match\n> Have fun");
    const [first, second] = book.groups[0].rules;
    expect(first).toMatchObject({ text: "First", items: ["one", "two"], highlight: false });
    expect(second).toMatchObject({ text: "Unbalanced match", items: [], highlight: true });
    expect(book.closing).toBe("Have fun");
  });

  it("puts rules typed before any title in an untitled group and ignores blank lines", () => {
    const book = parseRulebook("\nOnly rule\r\n\r\n");
    expect(book.groups).toEqual([{ letter: "A", title: "", rules: [{ number: 1, text: "Only rule", items: [], highlight: false }] }]);
  });

  it("is empty for an empty text", () => {
    expect(parseRulebook("")).toEqual({ groups: [], closing: null });
  });
});
