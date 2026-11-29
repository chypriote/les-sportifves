import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const seasons = sqliteTable(
  "seasons",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    isCurrent: integer("is_current", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("seasons_one_current").on(t.isCurrent).where(sql`${t.isCurrent} = 1`)],
);

// Emails are stored in lower case: one email belongs to one person only.
export const people = sqliteTable(
  "people",
  {
    id: text("id").primaryKey(),
    firstName: text("first_name").notNull(),
    surname: text("surname").notNull(),
    email: text("email"),
    phone: text("phone"),
    gender: text("gender", { enum: ["woman", "man", "non_binary_woman", "non_binary_man"] }),
    birthDate: text("birth_date"),
    // Only used to match HelloAsso Payments; never gives sign-in.
    payerEmails: text("payer_emails", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("people_email_unique").on(sql`lower(${t.email})`)],
);

// A Membership ends on endDate (exclusive); null means it runs to the end of the Season.
export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    endDate: text("end_date"),
    teamPreference: text("team_preference"),
  },
  (t) => [uniqueIndex("memberships_person_season").on(t.personId, t.seasonId)],
);

// Tables below are the ones Better Auth needs.
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("account_user_id").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("verification_identifier").on(t.identifier)],
);
