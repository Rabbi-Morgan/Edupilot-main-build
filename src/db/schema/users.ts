import { index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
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
    fullName: text("full_name").notNull(),
    // invited: never signed in yet · active: has signed in · disabled: cannot sign in
    status: text("status", { enum: ["invited", "active", "disabled"] })
      .notNull()
      .default("invited"),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("users_school_email_unique").on(table.schoolId, table.email),
    index("users_email_idx").on(table.email),
  ],
);

export type User = typeof users.$inferSelect;
export type UserStatus = User["status"];
