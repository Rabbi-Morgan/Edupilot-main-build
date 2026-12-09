import { boolean, date, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { classArms } from "./classes";
import { pupils } from "./people";
import { schools } from "./schools";
import { users } from "./users";

// One row per pupil per school day (S6). A day is two halves: a pupil present for one half
// counts 0.5 (plan S6, "half-day counting"). No row = absent both halves.
export const attendanceMarks = pgTable(
  "attendance_marks",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    // The pupil's class arm on that day, so a later class move does not rewrite old registers.
    classArmId: uuid("class_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    morning: boolean("morning").notNull().default(false),
    afternoon: boolean("afternoon").notNull().default(false),
    // First gate scan-in and last scan-out. Late = arrived after the school's "late after" time.
    arrivedAt: timestamp("arrived_at", { withTimezone: true }),
    leftAt: timestamp("left_at", { withTimezone: true }),
    markedBy: uuid("marked_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.pupilId, table.day] }),
    index("attendance_marks_school_day_idx").on(table.schoolId, table.day),
  ],
);

// A class teacher's "Confirm register" for one class arm and day. A register with no row
// counts as confirmed automatically once the school day has ended (worked out when read).
export const classRegisters = pgTable(
  "class_registers",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.classArmId, table.day] })],
);

// Figma A06.10: every correction with its reason. The audit log has the same change too.
export const attendanceCorrections = pgTable(
  "attendance_corrections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    // "present" | "morning" | "afternoon" | "absent" (see features/attendance/marks.ts)
    was: text("was").notNull(),
    now: text("now").notNull(),
    reason: text("reason").notNull(),
    changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("attendance_corrections_school_idx").on(table.schoolId, table.createdAt)],
);

export type AttendanceMark = typeof attendanceMarks.$inferSelect;
