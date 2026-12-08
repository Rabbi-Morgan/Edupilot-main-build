// REMOVABLE: example tenant table that exists only to prove tenant isolation in tests.
// To remove it: delete this file, its export in ./index.ts, the tests in
// tests/tenant-isolation.test.ts, then run `npm run db:generate` to create a drop migration.
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

export const schoolNotes = pgTable(
  "school_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("school_notes_school_id_idx").on(table.schoolId)],
);

export type SchoolNote = typeof schoolNotes.$inferSelect;
