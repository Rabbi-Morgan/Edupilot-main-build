// Platform Console: the platform owner's accounts and the platform audit log.
//
// CENTRAL DATA, NOT TENANT DATA: the people who run the platform do not belong to a school, so
// these tables have no school_id. Row-level security is on with no policy and no grant, so the
// school app's restricted role (withSchool) can never read them. Only src/features/platform/
// uses them, on the owner connection (docs/PLATFORM-CONSOLE.md).
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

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

export type PlatformOwner = typeof platformOwners.$inferSelect;
export type PlatformAuditEntry = typeof platformAudit.$inferSelect;
