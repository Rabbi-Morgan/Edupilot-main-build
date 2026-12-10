// S16: a pupil's mock exam result, copied from Edupilot Practice into the school's own data so
// parents and teachers see it in the school app (view only). TENANT DATA: school_id, RLS.
// Practice writes it inside withSchool when a linked pupil's mock is marked
// (src/features/practice/sync.ts). Only the score and weak topics come across, no answers.
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { classArms } from "./classes";
import { pupils } from "./people";
import { schools } from "./schools";

export const mockResults = pgTable(
  "mock_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    // The pupil's arm when they sat the mock, so a later class move keeps history right.
    classArmId: uuid("class_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    // The Practice attempt (central data; no foreign key across the two). Unique: sent once.
    attemptId: uuid("attempt_id").notNull().unique(),
    examName: text("exam_name").notNull(),
    subject: text("subject").notNull(),
    mockTitle: text("mock_title").notNull(),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    weakTopics: jsonb("weak_topics").$type<string[]>().notNull().default([]),
    tabLeaves: integer("tab_leaves").notNull().default(0),
    minutesUsed: integer("minutes_used").notNull(),
    satAt: timestamp("sat_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("mock_results_school_pupil_idx").on(table.schoolId, table.pupilId)],
);
