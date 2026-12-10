// Edupilot Practice (S15): the separate exam practice app at /practice.
//
// CENTRAL DATA, NOT TENANT DATA: the question bank belongs to the Edupilot practice team,
// not to a school, so these tables have no school_id (owner's choice, S15; docs/DECISIONS.md).
// Row-level security is turned on with no policy, so the school app's restricted role
// (edupilot_app, used by withSchool) can never read them. Only src/features/practice/ reads
// them, through the owner connection (getDb), marked "CENTRAL PRACTICE DATA".
import { sql } from "drizzle-orm";
import { boolean, customType, index, integer, jsonb, pgTable, serial, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export type PracticeRole = "learner" | "editor";

// Someone who uses Practice. Learners sign up themselves (email + password) or arrive from
// a school through the parent portal (school_id + pupil_id, no password). Editors are the
// practice team, made with `npm run practice:editor`.
export const practiceAccounts = pgTable(
  "practice_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    role: text("role").$type<PracticeRole>().notNull().default("learner"),
    fullName: text("full_name").notNull(),
    // Lower case. Null for pupils who come from a school (they sign in through the link).
    email: text("email"),
    // scrypt "salt:hash" (src/features/practice/password.ts). Null = no password yet.
    passwordHash: text("password_hash"),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    // Set for pupils linked from a school. Only names are shared (Figma A17.3).
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id"),
    className: text("class_name").notNull().default(""),
    // The exam the learner is preparing for (Figma Q02 "BECE preparation").
    formatId: uuid("format_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("practice_accounts_email_unique").on(table.email).where(sql`${table.email} is not null`),
    uniqueIndex("practice_accounts_pupil_unique").on(table.schoolId, table.pupilId).where(sql`${table.pupilId} is not null`),
  ],
);

// Signed-in devices for Practice. Separate from the school app's sessions and cookie.
export const practiceSessions = pgTable("practice_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => practiceAccounts.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PracticeTokenKind = "reset" | "school_link";

// One-time tokens: password reset links and the parent portal's "Open Practice" link.
// Only the hash is stored; each works once and expires.
export const practiceTokens = pgTable("practice_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").$type<PracticeTokenKind>().notNull(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => practiceAccounts.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FormatCategory = "national" | "international" | "school";

// An exam questions are written for, e.g. BECE (national), Cambridge Checkpoint
// (international), Common Entrance (school-level). Figma Q08.
export const practiceFormats = pgTable("practice_formats", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  category: text("category").$type<FormatCategory>().notNull(),
  // Shown to learners, e.g. "JSS 3".
  forClass: text("for_class").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A reading passage several questions share (comprehension).
export const practicePassages = pgTable("practice_passages", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull().unique(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A CSV import (Figma Q09). Numbered so editors can say "batch 12".
export const practiceImports = pgTable("practice_imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: serial("number").notNull(),
  fileName: text("file_name").notNull(),
  rowsRead: integer("rows_read").notNull(),
  imported: integer("imported").notNull(),
  errors: integer("errors").notNull(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => practiceAccounts.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// single = one right option, multiple = several right options, true_false, fill_in = typed.
export type QuestionType = "single" | "multiple" | "true_false" | "fill_in";
export type QuestionLevel = "easy" | "medium" | "hard";
// Imported and new questions start in review; an editor makes them live (Figma Q07).
export type QuestionStatus = "draft" | "in_review" | "live";

export const practiceQuestions = pgTable(
  "practice_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Short number editors quote, e.g. "#4821".
    number: serial("number").notNull(),
    formatId: uuid("format_id")
      .notNull()
      .references(() => practiceFormats.id),
    subject: text("subject").notNull(),
    topic: text("topic").notNull(),
    level: text("level").$type<QuestionLevel>().notNull(),
    type: text("type").$type<QuestionType>().notNull(),
    // Text may hold maths between $ signs, e.g. "Simplify $\frac{6}{8}$" (KaTeX).
    stem: text("stem").notNull(),
    // Options A, B, C… (single and multiple only).
    options: jsonb("options").$type<string[]>().notNull().default([]),
    // single / multiple: option positions (0 = A). true_false: [0] = True, [1] = False.
    correct: jsonb("correct").$type<number[]>().notNull().default([]),
    // fill_in: every accepted answer, compared ignoring case and spaces.
    accepted: jsonb("accepted").$type<string[]>().notNull().default([]),
    explanation: text("explanation").notNull().default(""),
    passageId: uuid("passage_id").references(() => practicePassages.id, { onDelete: "set null" }),
    // A diagram, PNG or JPEG, at most 300 KB.
    image: bytea("image"),
    imageType: text("image_type"),
    status: text("status").$type<QuestionStatus>().notNull().default("in_review"),
    // Set by the import when the same question text is already in the bank.
    duplicateOf: integer("duplicate_of"),
    importId: uuid("import_id").references(() => practiceImports.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => practiceAccounts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("practice_questions_pick_idx").on(table.formatId, table.subject, table.topic, table.status),
  ],
);

// A learner's latest answer to a question in practice mode (one row per question).
export const practiceAnswers = pgTable(
  "practice_answers",
  {
    accountId: uuid("account_id")
      .notNull()
      .references(() => practiceAccounts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => practiceQuestions.id, { onDelete: "cascade" }),
    // What the learner chose: option positions, or the typed answer for fill_in.
    chosen: jsonb("chosen").$type<number[] | string>().notNull(),
    isCorrect: boolean("is_correct").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("practice_answers_unique").on(table.accountId, table.questionId)],
);

// "Flag question" in practice mode (Figma Q03): a possible mistake for an editor to check.
export const practiceReports = pgTable("practice_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  questionId: uuid("question_id")
    .notNull()
    .references(() => practiceQuestions.id, { onDelete: "cascade" }),
  accountId: uuid("account_id")
    .notNull()
    .references(() => practiceAccounts.id, { onDelete: "cascade" }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A school whose parents may open Practice for their children (Figma Q12 School link).
// No row = not connected. paused_at set = the button is hidden for now.
export const practiceSchoolLinks = pgTable("practice_school_links", {
  schoolId: uuid("school_id")
    .primaryKey()
    .references(() => schools.id, { onDelete: "cascade" }),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PracticeAccount = typeof practiceAccounts.$inferSelect;
export type PracticeQuestion = typeof practiceQuestions.$inferSelect;
export type PracticeFormat = typeof practiceFormats.$inferSelect;
