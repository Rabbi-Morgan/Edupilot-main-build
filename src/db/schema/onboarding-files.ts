import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// The pupil and parent file checked in Add school step 4 (Figma P01.4), kept for the school's
// Administrator to import from Pupils → Import once classes exist (owner's choice, S19: "check now,
// import later"). Tenant data: the school reads it through withSchool; the console writes it once.
export const onboardingFiles = pgTable("onboarding_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  // The rows as CSV in the pupil import template's columns (an XLSX upload is converted).
  csv: text("csv").notNull(),
  rowsReady: integer("rows_ready").notNull(),
  rowsToFix: integer("rows_to_fix").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type OnboardingFile = typeof onboardingFiles.$inferSelect;
