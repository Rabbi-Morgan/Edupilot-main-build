// S14 promotion and session rollover (Figma A10). Owner's answers: docs/sprints/S14/paused.md.
import { index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uuid, boolean } from "drizzle-orm/pg-core";
import { academicSessions } from "./calendar";
import { classArms, classes } from "./classes";
import { pupils, type PupilStatus } from "./people";
import { schools } from "./schools";
import { users } from "./users";

// The promotion rule of one school level (owner's choice: per level). A level without a row
// uses the pass mark of its report scheme and no required subjects.
export const promotionRules = pgTable(
  "promotion_rules",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    level: text("level").notNull(),
    // The yearly average (and each required subject's yearly average) must reach this.
    passMark: integer("pass_mark").notNull(),
    requiredSubjectIds: jsonb("required_subject_ids").$type<string[]>().notNull().default([]),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.schoolId, table.level] })],
);

// Where a class moves to at the end of a session: the next class, or "graduates" (the top
// class leaves). Set by the school on the Rules page; promotion cannot run without it.
export const promotionSteps = pgTable(
  "promotion_steps",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .primaryKey()
      .references(() => classes.id, { onDelete: "cascade" }),
    nextClassId: uuid("next_class_id").references(() => classes.id, { onDelete: "set null" }),
    graduates: boolean("graduates").notNull().default(false),
  },
);

export type PromotionRunStatus = "draft" | "applied" | "locked";

// One promotion per session: draft (proposal and review) → applied (pupils moved; can be
// undone) → locked by the Director. Undo also stops once the next session's first term opens.
export const promotionRuns = pgTable(
  "promotion_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    nextSessionId: uuid("next_session_id").references(() => academicSessions.id, { onDelete: "set null" }),
    status: text("status").$type<PromotionRunStatus>().notNull().default("draft"),
    proposedAt: timestamp("proposed_at", { withTimezone: true }).notNull().defaultNow(),
    proposedBy: uuid("proposed_by").references(() => users.id, { onDelete: "set null" }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    appliedBy: uuid("applied_by").references(() => users.id, { onDelete: "set null" }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: uuid("locked_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [unique("promotion_runs_school_session_unique").on(table.schoolId, table.sessionId)],
);

// "promote" in a class that graduates means the pupil leaves (graduated). "decide" is only ever
// suggested: no approved scored term (or early years), so the Director must choose.
export type PromotionOutcome = "promote" | "repeat";
export type PromotionSuggestion = PromotionOutcome | "decide";

// One pupil in a run: the proposal, the Director's decision, the next arm, and (once applied)
// what the pupil was before, so an undo can put it back. Kept after locking: this is history.
export const promotionPupils = pgTable(
  "promotion_pupils",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => promotionRuns.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    fromArmId: uuid("from_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    // Mean of the approved term averages; null when none.
    average: numeric("average", { precision: 5, scale: 1, mode: "number" }),
    termsUsed: integer("terms_used").notNull().default(0),
    // Required subjects whose yearly average is below the pass mark (names, for the reason).
    belowRequired: jsonb("below_required").$type<string[]>().notNull().default([]),
    suggested: text("suggested").$type<PromotionSuggestion>().notNull(),
    // Null = follow the suggestion. Set by the Director, with a reason (audited).
    decision: text("decision").$type<PromotionOutcome>(),
    reason: text("reason").notNull().default(""),
    // The arm for next session (management may reshuffle). Null for a graduate.
    toArmId: uuid("to_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    // Filled when applied; read by undo.
    appliedOutcome: text("applied_outcome").$type<PromotionOutcome | "graduate">(),
    oldStatus: text("old_status").$type<PupilStatus>(),
    oldSubjectIds: jsonb("old_subject_ids").$type<string[]>(),
  },
  (table) => [primaryKey({ columns: [table.runId, table.pupilId] }), index("promotion_pupils_school_idx").on(table.schoolId)],
);

// A class arm the reviewer has confirmed ("Reviewed" on Figma A10.d1).
export const promotionArmReviews = pgTable(
  "promotion_arm_reviews",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => promotionRuns.id, { onDelete: "cascade" }),
    armId: uuid("arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.runId, table.armId] })],
);

export type PromotionRun = typeof promotionRuns.$inferSelect;
export type PromotionPupil = typeof promotionPupils.$inferSelect;
