import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// One row per school. Wakefield is just the first row, never special code.
export const schools = pgTable("schools", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type School = typeof schools.$inferSelect;
