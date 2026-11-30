import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeAll, expect, it } from "vitest";
import { seasons } from "../app/db/schema";
import { migrate, addSeason } from "./harness";

beforeAll(async () => {
  await migrate();
});

it("the first migration creates the seasons table", async () => {
  const db = drizzle(env.DB);
  await addSeason();
  expect(await db.select().from(seasons)).toHaveLength(1);
});
