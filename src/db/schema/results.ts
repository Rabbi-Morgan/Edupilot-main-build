import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { terms } from "./calendar";
import { classArms, subjects } from "./classes";
import { pupils } from "./people";
import { schools } from "./schools";
import { users } from "./users";
import { signatures } from "./signatures";

// One part of a subject's score, e.g. CA1 out of 20. The key never changes once made, so
// stored marks still find their component after it is renamed.
export type SchemeComponent = { key: string; name: string; max: number };
export type SchemeBand = { grade: string; min: number; max: number; remark: string };

// How one school level scores and grades results (Figma A07.4–A07.6; owner's choice for S7:
// one scheme per level). A level without a row uses the defaults in
// src/features/results/schemes.ts. Early years has no components: it uses the rubric levels.
export const reportSchemes = pgTable(
  "report_schemes",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    level: text("level").notNull(),
    components: jsonb("components").$type<SchemeComponent[]>().notNull(),
    bands: jsonb("bands").$type<SchemeBand[]>().notNull(),
    passMark: integer("pass_mark").notNull().default(40),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.schoolId, table.level] })],
);

// S8: which report card a level prints (Figma A07.3, A07.3b, A07.3c). A level without a row
// prints "classic". Early years always prints the rubric card (A07.18), so it has no row.
export type ReportLayout = "classic" | "subject_comments" | "landscape";
export const reportLayouts = pgTable(
  "report_layouts",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    level: text("level").notNull(),
    layout: text("layout").$type<ReportLayout>().notNull().default("classic"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.schoolId, table.level] })],
);

// The scheme a term used, copied when the term's first score for that level is saved, so a
// scheme edit applies from the next term and past results never change (Figma A07.4 note).
export const termSchemes = pgTable(
  "term_schemes",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    level: text("level").notNull(),
    components: jsonb("components").$type<SchemeComponent[]>().notNull(),
    bands: jsonb("bands").$type<SchemeBand[]>().notNull(),
    passMark: integer("pass_mark").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.termId, table.level] })],
);

// One pupil's result in one subject for one term: marks per component (scored levels) or a
// rubric level (early years), and the subject comment. Totals and grades are worked out when
// read, from the term's scheme.
export const subjectResults = pgTable(
  "subject_results",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    // The pupil's class arm when the result was entered, so a class move keeps old results.
    classArmId: uuid("class_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    // { componentKey: mark }, e.g. { "ca1": 18, "exam": 52 }. A missing key = not entered yet.
    marks: jsonb("marks").$type<Record<string, number>>().notNull().default({}),
    // Early years: position in rubric_levels (1 = lowest). Null = not chosen yet.
    rubricLevel: integer("rubric_level"),
    comment: text("comment").notNull().default(""),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.termId, table.pupilId, table.subjectId] }),
    index("subject_results_school_term_arm_idx").on(table.schoolId, table.termId, table.classArmId),
  ],
);

// A teacher's sheet: one subject of one class arm for one term. "submitted" locks it for the
// teacher until an approver reopens the class (owner's choice: subject in, class out).
export const resultSheets = pgTable(
  "result_sheets",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    status: text("status").$type<"draft" | "submitted">().notNull().default("draft"),
    submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.termId, table.classArmId, table.subjectId] })],
);

// A class arm's approved results for a term. A row = approved; reopening or an edit after
// approval deletes it (single-stage approval, plan S7).
export const classApprovals = pgTable(
  "class_approvals",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
    // S22: the signatures frozen onto the class's cards when it was approved (null: none saved).
    // Reopening deletes the approval, and with it the signatures.
    classTeacherSignatureId: uuid("class_teacher_signature_id").references(() => signatures.id, { onDelete: "set null" }),
    directorSignatureId: uuid("director_signature_id").references(() => signatures.id, { onDelete: "set null" }),
  },
  (table) => [primaryKey({ columns: [table.termId, table.classArmId] })],
);

// The class teacher's and the Head of School's comment on a pupil's term (Figma A07.11, A07.21).
export const pupilComments = pgTable(
  "pupil_comments",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    classTeacherComment: text("class_teacher_comment").notNull().default(""),
    headComment: text("head_comment").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.termId, table.pupilId] })],
);

// The approval history of a class arm's results (Figma A07.12): submitted, approved, reopened
// (with the reason), approval cleared by an edit. The audit log has the old and new values.
export const resultHistory = pgTable(
  "result_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    action: text("action").$type<"submitted" | "approved" | "reopened" | "edited">().notNull(),
    detail: text("detail").notNull(),
    byUser: uuid("by_user").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("result_history_school_term_arm_idx").on(table.schoolId, table.termId, table.classArmId)],
);
