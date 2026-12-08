import { integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// The school's default grade bands (A 70–100 … F 0–39). They must cover 0 to 100 with no
// gaps or overlaps (checked in src/features/setup/grading.ts). S7's per-level schemes start
// as copies of these. Figma A07.6.
export const gradeBands = pgTable(
  "grade_bands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    grade: text("grade").notNull(),
    minScore: integer("min_score").notNull(),
    maxScore: integer("max_score").notNull(),
    remark: text("remark").notNull().default(""),
  },
  (table) => [unique("grade_bands_school_grade_unique").on(table.schoolId, table.grade)],
);

// The early-years rubric scale (Emerging … Exceeding), lowest first. Figma A07.20.
export const rubricLevels = pgTable(
  "rubric_levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
    meaning: text("meaning").notNull().default(""),
  },
  (table) => [unique("rubric_levels_school_position_unique").on(table.schoolId, table.position)],
);

export type GradeBand = typeof gradeBands.$inferSelect;
export type RubricLevel = typeof rubricLevels.$inferSelect;
