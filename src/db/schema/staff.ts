import { customType, date, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { classArms, subjects } from "./classes";
import { schools } from "./schools";
import { users } from "./users";

export type StaffCategory = "teaching" | "administration" | "gate_security" | "drivers_support";
export type StaffStatus = "active" | "on_leave" | "left";
export type EmploymentType = "full_time" | "part_time" | "contract";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Everyone who works at the school, with or without a sign-in (Figma A19.1, A19.2). Pay details
// live in payroll (S23, pay_records).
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
    // S23 (Figma A19.2): Staff ID "WIS-S-0049", given when the record is saved; printed on the
    // staff ID card. Existing staff were numbered by drizzle/0051_s23_staff_cards.sql.
    staffNumber: text("staff_number").notNull(),
    startDate: date("start_date", { mode: "string" }),
    employmentType: text("employment_type").$type<EmploymentType>().notNull().default("full_time"),
    // Square JPEG, like pupils' photos (at most 200 KB). Shown on the staff ID card.
    photo: bytea("photo"),
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("staff_school_idx").on(table.schoolId),
    unique("staff_user_unique").on(table.userId),
    unique("staff_number_unique").on(table.schoolId, table.staffNumber),
  ],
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
