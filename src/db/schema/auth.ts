import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

// A one-time link emailed to a person: an invitation (set your first password, 30 days) or a
// password reset (1 hour). Only the SHA-256 hash of the token is stored. A link works once:
// used_at is set when the person presses the button, and sending a new link of the same kind
// sets revoked_at on the older ones.
export const accountLinks = pgTable(
  "account_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["invitation", "reset"] }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    // The Administrator who sent an invitation; empty for a reset the person asked for.
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_links_user_idx").on(table.userId, table.kind)],
);

// Password hashes (argon2id), one per person who has set a password. Kept out of `users` on
// purpose: the app's database role has no grant on this table at all, so no page, query or
// Administrator can ever read a hash. Only the sign-in code (owner connection) uses it.
export const userPasswords = pgTable("user_passwords", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});

// A signed-in device. The browser cookie holds a random token; only its hash is stored.
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    // e.g. "Chrome on Windows", worked out from the browser's user agent.
    device: text("device").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    // Moves forward each time the session is used (30 days without use ends it).
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    // S26. Signing in at the shared address makes the session here, then hands it to the school's
    // own address with a one-time code (only its hash is stored; it works for 2 minutes).
    handoverHash: text("handover_hash").unique(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export type Session = typeof sessions.$inferSelect;
