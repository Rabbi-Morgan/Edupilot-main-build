import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Where a school is on the platform (Platform Console, Figma P01):
//   onboarding  added in the console; becomes active when its first Administrator sets a password
//   active      in use (every school made before the console is active)
//   suspended   nobody at the school can sign in; set and lifted by the platform owner
export type SchoolStatus = "onboarding" | "active" | "suspended";

// One row per school. Wakefield is just the first row, never special code.
export const schools = pgTable("schools", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  status: text("status").$type<SchoolStatus>().notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type School = typeof schools.$inferSelect;
