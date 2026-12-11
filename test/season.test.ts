import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { currentSeasonId, getCurrentSeason, isDate, previousSeasonId, resolveSeasonId, seasonExists, today } from "../app/seasons.server";
import { addCurrentSeason, addSeason, resetDb } from "./harness";

beforeEach(async () => {
  await resetDb();
  await addSeason({ id: "2024-25", startDate: "2024-09-01", endDate: "2025-06-30" });
  await addSeason({ id: "2025-26", startDate: "2025-09-01", endDate: "2026-06-30" });
});

describe("the Season module", () => {
  it("gives the current Season", async () => {
    await addCurrentSeason();
    expect(await currentSeasonId(env.DB)).toBe("2026-27");
    expect(await getCurrentSeason(env.DB)).toMatchObject({ id: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30" });
  });

  it("gives nothing when no Season is current", async () => {
    expect(await currentSeasonId(env.DB)).toBeNull();
    expect(await getCurrentSeason(env.DB)).toBeNull();
  });

  it("gives the Season before a Season, by start date", async () => {
    await addCurrentSeason();
    expect(await previousSeasonId(env.DB, "2026-27")).toBe("2025-26");
    expect(await previousSeasonId(env.DB, "2025-26")).toBe("2024-25");
  });

  it("gives no previous Season for the first Season or an unknown one", async () => {
    expect(await previousSeasonId(env.DB, "2024-25")).toBeNull();
    expect(await previousSeasonId(env.DB, "nope")).toBeNull();
  });

  it("shows the requested Season when it exists, else the Season that starts last", async () => {
    await addCurrentSeason();
    await addSeason({ id: "2027-28", startDate: "2027-09-01", endDate: "2028-06-30", isDraft: true });
    expect(await resolveSeasonId(env.DB, "2025-26")).toBe("2025-26");
    expect(await resolveSeasonId(env.DB, "nope")).toBe("2027-28");
    expect(await resolveSeasonId(env.DB, null)).toBe("2027-28");
  });

  it("says if a Season exists", async () => {
    expect(await seasonExists(env.DB, "2025-26")).toBe(true);
    expect(await seasonExists(env.DB, "nope")).toBe(false);
  });

  it("gives the day in Paris, also between midnight and the UTC midnight", () => {
    // 00:30 in Paris: winter is UTC+1, summer is UTC+2.
    expect(today(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
    expect(today(new Date("2026-07-05T22:30:00Z"))).toBe("2026-07-06");
    expect(today(new Date("2026-07-06T12:00:00Z"))).toBe("2026-07-06");
  });

  it("accepts a real day written YYYY-MM-DD and nothing else", () => {
    expect(isDate("2026-09-01")).toBe(true);
    expect(isDate("2028-02-29")).toBe(true);
    for (const text of ["", "2026-9-1", "01/09/2026", "2026-13-01", "2026-02-30", "2026-09-01T10:00", "tomorrow"]) expect(isDate(text)).toBe(false);
  });
});
