import { index, pgTable, smallint, text, timestamp, unique, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// A person who can sign in to one school. The same email at two schools is two rows,
// so each school controls its own accounts.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // Always stored in lower case so lookups are case-insensitive.
    email: text("email").notNull(),
    // Sign-in name, unique in the school, lower case, no "@" (so it never looks like an email).
    username: text("username").notNull(),
    fullName: text("full_name").notNull(),
    // invited: no password yet (waiting for the invitation) · active: has a password · disabled: cannot sign in
    status: text("status", { enum: ["invited", "active", "disabled"] })
      .notNull()
      .default("invited"),
    // Wrong passwords in a row; at 10 the account is locked until locked_until (15 minutes).
    failedSignIns: smallint("failed_sign_ins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    // "Invite everyone waiting" sets these; the regular job (/jobs/tick) sends the invitation
    // in batches and clears them, so thousands of emails never run inside one click.
    inviteQueuedAt: timestamp("invite_queued_at", { withTimezone: true }),
    inviteQueuedBy: uuid("invite_queued_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("users_school_email_unique").on(table.schoolId, table.email),
    unique("users_school_username_unique").on(table.schoolId, table.username),
    index("users_email_idx").on(table.email),
    index("users_invite_queue_idx").on(table.schoolId, table.inviteQueuedAt),
  ],
);

export type User = typeof users.$inferSelect;
export type UserStatus = User["status"];
