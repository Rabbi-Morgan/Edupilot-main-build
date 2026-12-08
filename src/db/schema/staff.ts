import { index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { classArms, subjects } from "./classes";
import { schools } from "./schools";
import { users } from "./users";

export type StaffCategory = "teaching" | "administration" | "gate_security" | "drivers_support";
export type StaffStatus = "active" | "on_leave" | "left";

// Everyone who works at the school, with or without a sign-in (Figma A19.1). Pay details
// belong to payroll, a later sprint.
export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    category: text("category").$type<StaffCategory>().notNull(),
    // "Class Teacher, Primary 4A", "Gate officer"…
    position: text("position").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    status: text("status").$type<StaffStatus>().notNull().default("active"),
    // The person's sign-in account, if they have one (Users and access).
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("staff_school_idx").on(table.schoolId), unique("staff_user_unique").on(table.userId)],
);

// The class teacher of one arm (5A). One per arm.
export const armClassTeachers = pgTable(
  "arm_class_teachers",
  {
    classArmId: uuid("class_arm_id")
      .primaryKey()
      .references(() => classArms.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
  },
  (table) => [index("arm_class_teachers_staff_idx").on(table.staffId)],
);

// Who teaches a subject to one arm. One teacher per subject per arm, so score entry (S7)
// knows exactly who may enter it.
export const subjectTeachers = pgTable(
  "subject_teachers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
  },
  (table) => [
    unique("subject_teachers_subject_arm_unique").on(table.subjectId, table.classArmId),
    index("subject_teachers_staff_idx").on(table.staffId),
  ],
);

export type Staff = typeof staff.$inferSelect;
