import { boolean, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// Levels are a fixed list in code (src/features/setup/levels.ts): early_years, primary,
// junior_secondary, senior_secondary.

// A class such as "Primary 5". Figma A03.3.
export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    level: text("level").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("classes_school_name_unique").on(table.schoolId, table.name)],
);

// An arm of a class: "A", "B", or "Science", "Arts". Pupils join arms in S3.
export const classArms = pgTable(
  "class_arms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("class_arms_class_name_unique").on(table.classId, table.name)],
);

// A subject offered at one level, e.g. Mathematics for Primary.
export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    level: text("level").notNull(),
    // S8 report cards (Figma A07.3c): subjects with the same group, e.g. "Literacy", print
    // together with one remark and count as one bar in the pupil-vs-class chart. "" = own row.
    reportGroup: text("report_group").notNull().default(""),
    // S8: shown as a grade only (Figma A07.3c "Other") and left out of the pupil's average.
    gradeOnly: boolean("grade_only").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("subjects_school_level_name_unique").on(table.schoolId, table.level, table.name)],
);

export type SchoolClass = typeof classes.$inferSelect;
export type ClassArm = typeof classArms.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
