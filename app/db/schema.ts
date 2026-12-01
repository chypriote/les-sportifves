import { REGULARITIES, type PlayerLevel } from "../memberships";
import { sql } from "drizzle-orm";
import type { OtherGame, RankingEntry } from "../fsgt";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const seasons = sqliteTable(
  "seasons",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    isCurrent: integer("is_current", { mode: "boolean" }).notNull().default(false),
    // The next Season while Admins prepare it; at most one. Publishing makes it current.
    isDraft: integer("is_draft", { mode: "boolean" }).notNull().default(false),
    helloassoFormSlug: text("helloasso_form_slug"),
  },
  (t) => [
    uniqueIndex("seasons_one_current").on(t.isCurrent).where(sql`${t.isCurrent} = 1`),
    uniqueIndex("seasons_one_draft").on(t.isDraft).where(sql`${t.isDraft} = 1`),
  ],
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
    // One free text, and the postal address; all optional.
    nationality: text("nationality"),
    address: text("address"),
    postalCode: text("postal_code"),
    city: text("city"),
    // Only used to match HelloAsso Payments; never gives sign-in.
    payerEmails: text("payer_emails", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
    // R2 key of the one photo; a new upload replaces it.
    photoKey: text("photo_key"),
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
    // Both from the HelloAsso form; a Membership with no answer has none.
    // 1 (grand débutant) to 5 (confirmé).
    playerLevel: integer("player_level").$type<PlayerLevel>(),
    // How often a 5-a-side player can come on Wednesdays.
    regularity: text("regularity", { enum: REGULARITIES }),
    // The Membership Formats: both false is a simple membership.
    fiveASide: integer("five_a_side", { mode: "boolean" }).notNull().default(false),
    sevenASide: integer("seven_a_side", { mode: "boolean" }).notNull().default(false),
    // The date and time of the order, as a UTC ISO string.
    registeredAt: text("registered_at"),
    // From the health questionnaire answer; null is "not known".
    medicalCertificateNeeded: integer("medical_certificate_needed", { mode: "boolean" }),
    // The Health Questionnaire: an Admin marks it received, with or without a file.
    questionnaireReceived: integer("questionnaire_received", { mode: "boolean" }).notNull().default(false),
    questionnaireKey: text("questionnaire_key"),
  },
  (t) => [uniqueIndex("memberships_person_season").on(t.personId, t.seasonId)],
);

// One Medical Certificate per person and Season; a new upload replaces it. validUntil is the last valid day.
export const medicalCertificates = sqliteTable(
  "medical_certificates",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    validUntil: text("valid_until").notNull(),
    r2Key: text("r2_key").notNull(),
  },
  (t) => [uniqueIndex("medical_certificates_person_season").on(t.personId, t.seasonId)],
);

// Admin Notes stay with the person across Seasons. Only the author edits or deletes, unless the author is no longer an Admin.
export const adminNotes = sqliteTable(
  "admin_notes",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    authorId: text("author_id")
      .notNull()
      .references(() => people.id),
    body: text("body").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("admin_notes_person").on(t.personId)],
);

// One row per licence number. personId is null while the row waits for an Admin to link it (or skipped = true).
// The contact columns are information only and never reach the people table.
export const licences = sqliteTable(
  "licences",
  {
    number: text("number").primaryKey(),
    personId: text("person_id").references(() => people.id),
    skipped: integer("skipped", { mode: "boolean" }).notNull().default(false),
    firstName: text("first_name").notNull(),
    surname: text("surname").notNull(),
    sex: text("sex"),
    birthDate: text("birth_date"),
    state: text("state").notNull(),
    issuedOn: text("issued_on"),
    validFrom: text("valid_from").notNull(),
    validUntil: text("valid_until").notNull(),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    postalCode: text("postal_code"),
    city: text("city"),
  },
  (t) => [index("licences_person").on(t.personId)],
);

// Shared by many Fields. The picture file lives in R2 under r2Key; it is null only for advice that predates pictures.
// Name and text: French is required, English is optional.
export const shoeAdvice = sqliteTable("shoe_advice", {
  id: text("id").primaryKey(),
  nameFr: text("name_fr").notNull(),
  nameEn: text("name_en"),
  textFr: text("text_fr").notNull(),
  textEn: text("text_en"),
  r2Key: text("r2_key"),
});

// An away Field has a name and an address only (isUsed = false); the other columns stay empty.
// Description and captions: French is required, English is optional.
export const fields = sqliteTable("fields", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  isUsed: integer("is_used", { mode: "boolean" }).notNull().default(false),
  fiveASide: integer("five_a_side", { mode: "boolean" }).notNull().default(false),
  sevenASide: integer("seven_a_side", { mode: "boolean" }).notNull().default(false),
  descriptionFr: text("description_fr"),
  descriptionEn: text("description_en"),
  shoeAdviceId: text("shoe_advice_id").references(() => shoeAdvice.id),
  mapsUrl: text("maps_url"),
  // Set by hand by Admins; everyone sees the Fields in this order.
  position: integer("position").notNull().default(0),
});

// kind "guide" is the ordered photo guide (how to get there); "field" is photos of the Field. Files live in R2 under r2Key.
export const fieldPhotos = sqliteTable(
  "field_photos",
  {
    id: text("id").primaryKey(),
    fieldId: text("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["guide", "field"] }).notNull(),
    position: integer("position").notNull(),
    r2Key: text("r2_key").notNull(),
    captionFr: text("caption_fr"),
    captionEn: text("caption_en"),
  },
  (t) => [index("field_photos_field").on(t.fieldId, t.kind, t.position)],
);

// One per month of a Season. month ("YYYY-MM") stays where the app made it when an Admin moves the date, so it is not made twice.
export const sundayTournaments = sqliteTable(
  "sunday_tournaments",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    month: text("month").notNull(),
    date: text("date").notNull(),
    fieldId: text("field_id").references(() => fields.id),
    status: text("status", { enum: ["scheduled", "cancelled"] }).notNull().default("scheduled"),
    startTime: text("start_time"),
    registrationFormSlug: text("registration_form_slug"),
    paymentFormSlug: text("payment_form_slug"),
  },
  (t) => [uniqueIndex("sunday_tournaments_season_month").on(t.seasonId, t.month)],
);

// startTime is HH:MM in Paris time. address is free text typed by an Admin; an Open Event has no Field.
export const openEvents = sqliteTable("open_events", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  date: text("date").notNull(),
  startTime: text("start_time").notNull(),
  address: text("address").notNull(),
  description: text("description"),
});

// position orders the links of one Open Event, as the Admin set them.
export const openEventLinks = sqliteTable(
  "open_event_links",
  {
    id: text("id").primaryKey(),
    openEventId: text("open_event_id")
      .notNull()
      .references(() => openEvents.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    url: text("url").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [index("open_event_links_event").on(t.openEventId, t.position)],
);

// A Payment imported from HelloAsso, for a Membership Fee or (tournamentId set) for a Sunday Tournament.
// A manual Payment is typed by an Admin: manualType holds its free text type, and helloassoId is "manual:<id>".
// For a Membership Fee, personId stays null until the row matches one person or an Admin links it.
// An Unconfirmed Payment is a Membership Fee Payment that the Drive load made: helloassoId is "unconfirmed:<id>"
// until the HelloAsso import brings the same Payment and sets unconfirmed to false.
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    helloassoId: text("helloasso_id").notNull(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    personId: text("person_id").references(() => people.id),
    amountCents: integer("amount_cents").notNull(),
    paidAt: text("paid_at").notNull(),
    payerEmail: text("payer_email").notNull(),
    payerFirstName: text("payer_first_name").notNull(),
    payerSurname: text("payer_surname").notNull(),
    teamPreference: text("team_preference"),
    // The name of the HelloAsso price that the person chose, copied as text.
    priceName: text("price_name"),
    // The form answers, kept so that a Payment linked later gives them to the Membership.
    playerLevel: integer("player_level").$type<PlayerLevel>(),
    regularity: text("regularity", { enum: REGULARITIES }),
    tournamentId: text("tournament_id").references(() => sundayTournaments.id),
    manualType: text("manual_type"),
    unconfirmed: integer("unconfirmed", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("payments_helloasso_id").on(t.helloassoId), index("payments_person").on(t.personId)],
);

// The prices of a Season's HelloAsso membership form, by name, with the Formats that an Admin ticked for each.
export const seasonPrices = sqliteTable(
  "season_prices",
  {
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    fiveASide: integer("five_a_side", { mode: "boolean" }).notNull().default(false),
    sevenASide: integer("seven_a_side", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.name] })],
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

// content is JSON; its shape depends on kind (see app/sections.ts).
export const sections = sqliteTable(
  "sections",
  {
    id: text("id").primaryKey(),
    page: text("page", { enum: ["public", "adherent", "header"] }).notNull(),
    position: integer("position").notNull(),
    kind: text("kind", { enum: ["hero", "text", "text_image", "buttons", "blocks", "press", "faq", "video", "contact_form"] }).notNull(),
    content: text("content").notNull(),
  },
  (t) => [uniqueIndex("sections_page_position").on(t.page, t.position)],
);

// An Adherent's message asking the Admins to change their own data; an Admin marks it done after making the change.
export const changeRequests = sqliteTable(
  "change_requests",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    body: text("body").notNull(),
    state: text("state", { enum: ["open", "done"] }).notNull().default("open"),
    createdAt: text("created_at").notNull(),
    doneAt: text("done_at"),
  },
  (t) => [index("change_requests_person").on(t.personId)],
);

// Only Admins see Sunday Teams. A Tournament Participation has one teamId at most, so a person is in one Sunday Team at most.
export const sundayTeams = sqliteTable(
  "sunday_teams",
  {
    id: text("id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => sundayTournaments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (t) => [index("sunday_teams_tournament").on(t.tournamentId)],
);

// A Tournament Guest is a person row with no Membership, so their history stays when they become an Adherent.
export const tournamentParticipations = sqliteTable(
  "tournament_participations",
  {
    id: text("id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => sundayTournaments.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    paymentId: text("payment_id").references(() => payments.id, { onDelete: "set null" }),
    teamId: text("team_id").references(() => sundayTeams.id, { onDelete: "set null" }),
    level: text("level", { enum: ["beginner", "intermediate", "advanced"] }),
    playWith: text("play_with"),
  },
  (t) => [uniqueIndex("tournament_participations_unique").on(t.tournamentId, t.personId)],
);

export const FORMATS = ["five", "seven"] as const;
export type Format = (typeof FORMATS)[number];

// A Team belongs to one Season. Its Captains and players need a Membership for that Season.
export const teams = sqliteTable(
  "teams",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    name: text("name").notNull(),
    format: text("format", { enum: FORMATS }).notNull(),
    captainId: text("captain_id").references(() => people.id),
    // Only a 7-a-side Team can have a second Captain, with the same rights as the first.
    captain2Id: text("captain2_id").references(() => people.id),
    // The random part of a 7-a-side Team's iCal link. Made on first use; never changed.
    icalToken: text("ical_token"),
    // Jersey colours. A 5-a-side Team has one home colour and no away kit; see app/kits.ts.
    kitHome: text("kit_home", { mode: "json" }).$type<string[]>(),
    kitAway: text("kit_away", { mode: "json" }).$type<string[]>(),
    // A past Team made by the FSGT backfill: it has no players and is not listed.
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("teams_season").on(t.seasonId), uniqueIndex("teams_ical_token").on(t.icalToken)],
);

export const teamPlayers = sqliteTable(
  "team_players",
  {
    teamId: text("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
  },
  (t) => [uniqueIndex("team_players_unique").on(t.teamId, t.personId)],
);

// A man who registered for free on form 1. "waiting" until an Admin invites him; "removed" when he did not pay.
export const waitListEntries = sqliteTable(
  "wait_list_entries",
  {
    id: text("id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => sundayTournaments.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    registeredAt: text("registered_at").notNull(),
    status: text("status", { enum: ["waiting", "invited", "removed"] }).notNull().default("waiting"),
  },
  (t) => [uniqueIndex("wait_list_entries_unique").on(t.tournamentId, t.personId)],
);

// One per Monday of a Season, made by the app. date is the Monday (YYYY-MM-DD).
export const mondaySessions = sqliteTable(
  "monday_sessions",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    date: text("date").notNull(),
    cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
    note: text("note"),
    noteSavedBy: text("note_saved_by").references(() => people.id),
    noteSavedAt: text("note_saved_at"),
  },
  (t) => [uniqueIndex("monday_sessions_season_date").on(t.seasonId, t.date)],
);

export const sessionLeads = sqliteTable(
  "session_leads",
  {
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
  },
  (t) => [uniqueIndex("session_leads_person_season").on(t.personId, t.seasonId)],
);

// createdAt is the time of registration (ISO, with milliseconds); the list shows the earliest first.
export const mondayRegistrations = sqliteTable(
  "monday_registrations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => mondaySessions.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("monday_registrations_session_person").on(t.sessionId, t.personId)],
);

// One per Season. publishedAt stays null while the Fixtures are a draft that only Admins see.
export const championnatPlans = sqliteTable("championnat_plans", {
  seasonId: text("season_id")
    .primaryKey()
    .references(() => seasons.id),
  firstDate: text("first_date").notNull(),
  lastDate: text("last_date").notNull(),
  publishedAt: text("published_at"),
});

export const championnatSlots = sqliteTable(
  "championnat_slots",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    fieldId: text("field_id")
      .notNull()
      .references(() => fields.id),
    startTime: text("start_time").notNull(),
  },
  (t) => [uniqueIndex("championnat_slots_unique").on(t.seasonId, t.fieldId, t.startTime)],
);

// kind "add" needs fieldId and startTime; "remove" needs slotId; "change" needs slotId and the new fieldId.
export const championnatSlotChanges = sqliteTable(
  "championnat_slot_changes",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    date: text("date").notNull(),
    kind: text("kind", { enum: ["add", "remove", "change"] }).notNull(),
    slotId: text("slot_id").references(() => championnatSlots.id, { onDelete: "cascade" }),
    fieldId: text("field_id").references(() => fields.id),
    startTime: text("start_time"),
  },
  (t) => [index("championnat_slot_changes_season").on(t.seasonId, t.date)],
);

export const championnatFixtures = sqliteTable(
  "championnat_fixtures",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    date: text("date").notNull(),
    fieldId: text("field_id")
      .notNull()
      .references(() => fields.id),
    startTime: text("start_time").notNull(),
    teamAId: text("team_a_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    teamBId: text("team_b_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
  },
  (t) => [index("championnat_fixtures_season").on(t.seasonId, t.date)],
);

// The Invitation list of a Monday Session is also its attendance record. The person need not be registered.
export const mondayInvitations = sqliteTable(
  "monday_invitations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => mondaySessions.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => people.id),
  },
  (t) => [uniqueIndex("monday_invitations_session_person").on(t.sessionId, t.personId)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const opponents = sqliteTable("opponents", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kitHome: text("kit_home", { mode: "json" }).$type<string[]>(),
  kitAway: text("kit_away", { mode: "json" }).$type<string[]>(),
  // Made by the FSGT backfill for a club of a past Season.
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
});

// The FSGT group an Opponent plays in during a Season, as a letter ("B").
export const opponentGroups = sqliteTable(
  "opponent_groups",
  {
    opponentId: text("opponent_id")
      .notNull()
      .references(() => opponents.id, { onDelete: "cascade" }),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.opponentId, t.seasonId] })],
);

// One FSGT group of the FSGT website. Adherents see only published ones; updatedAt is the last import or edit.
export const fsgtTournaments = sqliteTable("fsgt_tournaments", {
  id: text("id").primaryKey(),
  seasonId: text("season_id")
    .notNull()
    .references(() => seasons.id),
  fsgtGroup: text("fsgt_group").notNull(),
  label: text("label").notNull(),
  isPast: integer("is_past", { mode: "boolean" }).notNull().default(false),
  isPublished: integer("is_published", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at"),
  // The games between two other clubs and the FSGT ranking, both replaced at each update.
  otherGames: text("other_games", { mode: "json" }).$type<OtherGame[]>(),
  ranking: text("ranking", { mode: "json" }).$type<RankingEntry[]>(),
});

// A team or Field name of the FSGT website tied to one of our records, many names to one record.
// alias is "team:name:<lower case name>" or "field:name:<lower case name>". fsgtId is the id on a live page, when it is known.
export const FSGT_ALIAS_KINDS = ["team", "opponent", "field"] as const;
export type FsgtAliasKind = (typeof FSGT_ALIAS_KINDS)[number];
export const fsgtAliases = sqliteTable(
  "fsgt_aliases",
  {
    alias: text("alias").primaryKey(),
    name: text("name").notNull(),
    fsgtId: text("fsgt_id"),
    kind: text("kind", { enum: FSGT_ALIAS_KINDS }).notNull(),
    recordId: text("record_id").notNull(),
  },
  (t) => [index("fsgt_aliases_fsgt_id").on(t.fsgtId)],
);

// A rest week of one of our Teams ("EXEMPT" on the FSGT page). Replaced at each update.
export const fsgtRests = sqliteTable(
  "fsgt_rests",
  {
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => fsgtTournaments.id, { onDelete: "cascade" }),
    journee: integer("journee").notNull(),
    teamId: text("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tournamentId, t.journee, t.teamId] })],
);

export const FIXTURE_STATUSES = ["scheduled", "postponed", "cancelled"] as const;
export type FixtureStatus = (typeof FIXTURE_STATUSES)[number];

// An FSGT Fixture of a 7-a-side Team. The score is both numbers or none; the note is for a postponed Fixture.
export const fixtures = sqliteTable(
  "fixtures",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    teamId: text("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    opponentId: text("opponent_id")
      .notNull()
      .references(() => opponents.id),
    // The FSGT backfill knows neither the Field nor the time.
    fieldId: text("field_id").references(() => fields.id),
    date: text("date").notNull(),
    kickoff: text("kickoff"),
    isHome: integer("is_home", { mode: "boolean" }).notNull(),
    status: text("status", { enum: FIXTURE_STATUSES }).notNull().default("scheduled"),
    note: text("note"),
    ourScore: integer("our_score"),
    theirScore: integer("their_score"),
    // Set by the FSGT import. forfeit is who forfeited, "us" or "them".
    tournamentId: text("tournament_id").references(() => fsgtTournaments.id),
    journee: integer("journee"),
    forfeit: text("forfeit", { enum: ["us", "them"] }),
  },
  (t) => [index("fixtures_team").on(t.teamId), index("fixtures_opponent").on(t.opponentId), index("fixtures_tournament").on(t.tournamentId)],
);

// A Wednesday an Admin cancelled after publication. It is not replayed and nothing is rebalanced.
export const championnatCancelledDays = sqliteTable(
  "championnat_cancelled_days",
  {
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id),
    date: text("date").notNull(),
    reason: text("reason"),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.date] })],
);

// The random part of the one iCal link of the Championnat Interne. It is never reset.
export const championnatCalendar = sqliteTable("championnat_calendar", {
  id: text("id").primaryKey(),
  token: text("token").notNull(),
});

// The text of the association's rules ("association") and of the 5-a-side rules ("foot5"); format in rules.ts. English is optional.
export const rulebooks = sqliteTable("rulebooks", {
  tab: text("tab").primaryKey(),
  textFr: text("text_fr").notNull(),
  textEn: text("text_en"),
});

// FSGT 7-a-side documents (PDF files in R2).
export const ruleDocuments = sqliteTable("rule_documents", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  r2Key: text("r2_key").notNull(),
});

// The Vault: Shared Logins of the Admins (#104). The password is encrypted with the VAULT_KEY Worker secret.
// A deleted login keeps deleted_at for 30 days; the app removes it for good when an Admin opens the Vault.
export const vaultLogins = sqliteTable("vault_logins", {
  id: text("id").primaryKey(),
  service: text("service").notNull(),
  link: text("link").notNull().default(""),
  username: text("username").notNull().default(""),
  password: text("password").notNull(),
  note: text("note").notNull().default(""),
  changedBy: text("changed_by")
    .notNull()
    .references(() => people.id),
  changedAt: text("changed_at").notNull(),
  deletedAt: text("deleted_at"),
});

// The version an edit replaced. It can be restored for one hour; the app removes older ones.
export const vaultVersions = sqliteTable("vault_versions", {
  id: text("id").primaryKey(),
  loginId: text("login_id")
    .notNull()
    .references(() => vaultLogins.id),
  service: text("service").notNull(),
  link: text("link").notNull(),
  username: text("username").notNull(),
  password: text("password").notNull(),
  note: text("note").notNull(),
  replacedAt: text("replaced_at").notNull(),
});

// One row for each Show or Copy.
export const vaultReveals = sqliteTable("vault_reveals", {
  id: text("id").primaryKey(),
  loginId: text("login_id")
    .notNull()
    .references(() => vaultLogins.id),
  personId: text("person_id")
    .notNull()
    .references(() => people.id),
  at: text("at").notNull(),
});
