import { customType, date, index, pgTable, primaryKey, text, timestamp, unique, uuid, boolean } from "drizzle-orm/pg-core";
import { classArms, subjects } from "./classes";
import { schools } from "./schools";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// A family: the guardians and children who belong together. One gate QR code per family
// (plan S3), so the person collecting three siblings shows one card.
export const families = pgTable(
  "families",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // "Okafor family". Taken from the first guardian's surname; editable.
    name: text("name").notNull(),
    // Random, so a QR code cannot be guessed from a name or number. Read by the gate in S6.
    qrToken: text("qr_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("families_qr_token_unique").on(table.qrToken), index("families_school_idx").on(table.schoolId)],
);

// A parent or other adult responsible for the children of one family.
export const guardians = pgTable(
  "guardians",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    // "Mother", "Father", "Aunt"… free text, as schools word it differently.
    relationship: text("relationship").notNull().default(""),
    // Digits only, e.g. "08035550142". Siblings are grouped by this number on import.
    phone: text("phone").notNull(),
    email: text("email").notNull().default(""),
    // The one the school contacts first (Figma A05.2 "Primary contact").
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("guardians_school_phone_idx").on(table.schoolId, table.phone), index("guardians_family_idx").on(table.familyId)],
);

// "graduated" (S14): the top class left at promotion. Lists of current pupils use "active".
export type PupilStatus = "active" | "withdrawn" | "graduated";

// A pupil. Fields confirmed by the owner for S3 (docs/sprints/S3/summary.md).
export const pupils = pgTable(
  "pupils",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // School ID, e.g. WIS/2026/0413. Also printed as the pupil's own QR code.
    admissionNumber: text("admission_number").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth", { mode: "string" }).notNull(),
    gender: text("gender").$type<"female" | "male">().notNull(),
    // Null when the arm is deleted or the pupil has left.
    classArmId: uuid("class_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    admissionDate: date("admission_date", { mode: "string" }).notNull(),
    homeAddress: text("home_address").notNull().default(""),
    // "New" on screen is worked out: active and admitted since the open term began.
    status: text("status").$type<PupilStatus>().notNull().default("active"),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id),
    // 400 × 400 JPEG made in the browser (Figma A05.4), at most 200 KB.
    photo: bytea("photo"),
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("pupils_school_admission_unique").on(table.schoolId, table.admissionNumber),
    index("pupils_class_arm_idx").on(table.classArmId),
    index("pupils_family_idx").on(table.familyId),
  ],
);

// Which subjects a pupil takes. New pupils get every subject of their level; electives
// (e.g. SS Science vs Arts) are ticked on the pupil's page.
export const pupilSubjects = pgTable(
  "pupil_subjects",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.pupilId, table.subjectId] })],
);

export type Pupil = typeof pupils.$inferSelect;
export type Family = typeof families.$inferSelect;
export type Guardian = typeof guardians.$inferSelect;
