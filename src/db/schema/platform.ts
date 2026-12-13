// Platform Console: the platform owner's accounts and the platform audit log.
//
// CENTRAL DATA, NOT TENANT DATA: the people who run the platform do not belong to a school, so
// these tables have no school_id. Row-level security is on with no policy and no grant, so the
// school app's restricted role (withSchool) can never read them. Only src/features/platform/
// uses them, on the owner connection (docs/PLATFORM-CONSOLE.md).
import { date, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// owner: does everything · support: views and acknowledges only (checked on the server).
export type ConsoleRole = "owner" | "support";

// Someone who runs the platform. Made only with `npm run console:owner` (no sign-up page).
export const platformOwners = pgTable("platform_owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  // Lower case.
  email: text("email").notNull().unique(),
  // argon2id (src/features/auth/password.ts). Null until the owner opens the printed link.
  passwordHash: text("password_hash"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  role: text("role").$type<ConsoleRole>().notNull().default("owner"),
  // Two-step sign-in with an authenticator app (src/features/platform/two-step.ts). The secret is
  // encrypted with SECRETS_KEY; null until the person scans the QR code and enters a code.
  totpSecret: text("totp_secret"),
  totpEnabledAt: timestamp("totp_enabled_at", { withTimezone: true }),
  // The last 30-second step a code was accepted for, so one code cannot be used twice.
  totpLastStep: integer("totp_last_step"),
  // One-time recovery codes (SHA-256 hashes); a used one is removed from the list.
  recoveryCodeHashes: text("recovery_code_hashes").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Signed-in devices for the console. Separate from the school app's sessions and cookie.
export const platformSessions = pgTable("platform_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => platformOwners.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  // Null after the password only: the session opens nothing but the two-step page until the
  // authenticator code is accepted.
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One-time "choose your password" links, printed by `npm run console:owner`. Only the hash is
// stored; each works once and expires.
export const platformTokens = pgTable("platform_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => platformOwners.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Every owner action: who, when, what, which school, old and new value. Append-only (no update
// or delete in the code). Figma P05 will show it; the rows start with the first console slice.
export const platformAudit = pgTable(
  "platform_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null when nobody was signed in (a wrong password for an unknown email is not recorded).
    ownerId: uuid("owner_id").references(() => platformOwners.id, { onDelete: "set null" }),
    // Name at the time, so the log still reads correctly if the owner is renamed.
    ownerName: text("owner_name").notNull(),
    // Machine name, e.g. "school.added". Listed in src/features/platform/audit.ts.
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    // The school's name at the time.
    schoolName: text("school_name"),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("platform_audit_created_idx").on(table.createdAt)],
);

// A school's licence (Figma P01.2). Central data: the school never sees it. Amounts are whole
// naira, entered by the owner (no prices are fixed in the code). Renewals and reminders: S24.
export const platformLicences = pgTable("platform_licences", {
  id: uuid("id").primaryKey().defaultRandom(),
  schoolId: uuid("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  // one_time: one licence fee, year one included, then annual maintenance · annual: a fee each year
  kind: text("kind").$type<"one_time" | "annual">().notNull(),
  startsOn: date("starts_on").notNull(),
  yearOneEndsOn: date("year_one_ends_on").notNull(),
  licenceFee: integer("licence_fee").notNull().default(0),
  maintenanceFee: integer("maintenance_fee").notNull().default(0),
  // "Pupils expected" from Add school step 1, for sizing the licence.
  pupilsExpected: integer("pupils_expected").notNull().default(0),
  paidOn: date("paid_on"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformOwner = typeof platformOwners.$inferSelect;
export type PlatformAuditEntry = typeof platformAudit.$inferSelect;
export type PlatformLicence = typeof platformLicences.$inferSelect;
