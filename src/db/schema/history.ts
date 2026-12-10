// S17: past results imported from a school's old spreadsheets (Wakefield has about four
// sessions in Excel). TENANT DATA: school_id, RLS like school_notes.
//
// Old results are kept apart from subject_results on purpose: old sessions have no terms,
// schemes or class arms in Edupilot, and history must never change live report cards or
// promotion. They are read only, on the pupil's record. Each import is one batch that can be
// undone as a unit (Figma A18.6 Import history).
import { index, numeric, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { pupils } from "./people";
import { schools } from "./schools";
import { users } from "./users";

export type ImportBatchStatus = "committed" | "undone";

export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // What was imported. Only "history" in S17; pupils and calendar imports keep their own pages.
    kind: text("kind").$type<"history">().notNull(),
    fileName: text("file_name").notNull(),
    // The uploaded file, kept with the record (brief section 18). CSV text, at most 5 MB.
    fileText: text("file_text").notNull(),
    accepted: smallint("accepted").notNull(),
    rejected: smallint("rejected").notNull(),
    status: text("status").$type<ImportBatchStatus>().notNull().default("committed"),
    runBy: uuid("run_by").references(() => users.id, { onDelete: "set null" }),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    undoneBy: uuid("undone_by").references(() => users.id, { onDelete: "set null" }),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (table) => [index("import_batches_school_idx").on(table.schoolId, table.runAt)],
);

// One subject's result for one pupil in one old term, as the spreadsheet had it.
export const historyResults = pgTable(
  "history_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => importBatches.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    // As written in the file, e.g. "2022/23" and "Primary 3A": old classes need not exist now.
    sessionName: text("session_name").notNull(),
    term: smallint("term").notNull(),
    className: text("class_name").notNull(),
    subject: text("subject").notNull(),
    // Total out of 100. Null when the sheet only had a grade or a comment (early years).
    score: numeric("score", { precision: 5, scale: 1, mode: "number" }),
    grade: text("grade").notNull().default(""),
    comment: text("comment").notNull().default(""),
  },
  (table) => [index("history_results_pupil_idx").on(table.schoolId, table.pupilId)],
);
