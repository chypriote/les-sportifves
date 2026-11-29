import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "../app/dates";

describe("formatDate", () => {
  it("writes a date in French", () => {
    expect(formatDate("fr", "2026-11-29")).toBe("29 nov. 2026");
  });

  it("writes a date in English", () => {
    expect(formatDate("en", "2026-11-29")).toBe("29 Nov 2026");
  });

  it("does not shift the day with the time zone", () => {
    expect(formatDate("fr", "2026-01-01")).toBe("1 janv. 2026");
  });
});

describe("formatDateTime", () => {
  it("writes a timestamp in Paris time in both languages", () => {
    expect(formatDateTime("fr", "2026-11-29T13:25:46Z")).toContain("29 nov. 2026");
    expect(formatDateTime("fr", "2026-11-29T13:25:46Z")).toContain("14:25");
    expect(formatDateTime("en", "2026-11-29T13:25:46Z")).toContain("29 Nov 2026");
    expect(formatDateTime("en", "2026-11-29T13:25:46Z")).toContain("14:25");
  });

  it("formats a plain date as a date", () => {
    expect(formatDateTime("en", "2026-11-29")).toBe("29 Nov 2026");
  });
});
