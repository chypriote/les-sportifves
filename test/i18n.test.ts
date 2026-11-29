import { describe, expect, it } from "vitest";
import { langFromPath, localePath, translate } from "../app/i18n";

describe("translate", () => {
  it("returns the French text for fr", () => {
    expect(translate("fr", { fr: { a: "bonjour" }, en: { a: "hello" } }, "a")).toBe("bonjour");
  });

  it("returns the English text for en", () => {
    expect(translate("en", { fr: { a: "bonjour" }, en: { a: "hello" } }, "a")).toBe("hello");
  });

  it("falls back to French when the English text is missing", () => {
    expect(translate("en", { fr: { a: "bonjour" }, en: {} }, "a")).toBe("bonjour");
  });
});

describe("langFromPath", () => {
  it.each([
    ["/", "fr"],
    ["/en", "en"],
    ["/en/", "en"],
    ["/en/anything", "en"],
    ["/english", "fr"],
  ])("%s is %s", (path, lang) => {
    expect(langFromPath(path)).toBe(lang);
  });
});

describe("localePath", () => {
  it("has no prefix in French and /en in English", () => {
    expect(localePath("fr")).toBe("/");
    expect(localePath("en")).toBe("/en");
  });
});
