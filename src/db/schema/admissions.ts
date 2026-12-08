import { date, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { classes } from "./classes";
import { pupils } from "./people";
import { schools } from "./schools";

// received → test_scheduled → admitted | declined (owner's choice in S4: the plan's four).
// "admitted" means the pupil record exists (pupil_id is set).
export type ApplicationStatus = "received" | "test_scheduled" | "admitted" | "declined";
// Who typed it in: the registrar at the office, or a family on the public form.
export type ApplicationSource = "office" | "online";

// One application for a place (Figma A11). Holds everything needed to create the pupil
// and family on "Admit", so nobody types it twice.
export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // APP-2027-0148: year received + a number that carries on across years.
    reference: text("reference").notNull(),
    source: text("source").$type<ApplicationSource>().notNull(),
    status: text("status").$type<ApplicationStatus>().notNull().default("received"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth", { mode: "string" }).notNull(),
    gender: text("gender").$type<"female" | "male">().notNull(),
    // The class the family is applying for; the arm is chosen on Admit.
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    // Kept as text so the application still reads well if the class is later renamed.
    className: text("class_name").notNull(),
    previousSchool: text("previous_school").notNull().default(""),
    homeAddress: text("home_address").notNull().default(""),
    guardianName: text("guardian_name").notNull(),
    guardianRelationship: text("guardian_relationship").notNull().default(""),
    guardianPhone: text("guardian_phone").notNull(),
    guardianEmail: text("guardian_email").notNull().default(""),
    // Entrance test or interview (no online test: out of scope).
    testAt: timestamp("test_at", { withTimezone: true }),
    testResult: text("test_result").notNull().default(""),
    notes: text("notes").notNull().default(""),
    declineReason: text("decline_reason").notNull().default(""),
    pupilId: uuid("pupil_id").references(() => pupils.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    // Wanted start date, if the family gave one.
    startDate: date("start_date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("applications_school_reference_unique").on(table.schoolId, table.reference),
    index("applications_school_status_idx").on(table.schoolId, table.status),
    index("applications_school_phone_idx").on(table.schoolId, table.guardianPhone),
  ],
);

export type Application = typeof applications.$inferSelect;
