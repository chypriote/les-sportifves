import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeAll, expect, it } from "vitest";
import { seasons } from "../app/db/schema";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

it("the first migration creates the seasons table", async () => {
  const db = drizzle(env.DB);
  await db
    .insert(seasons)
    .values({ id: "2026-27", name: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30" });
  expect(await db.select().from(seasons)).toHaveLength(1);
});
