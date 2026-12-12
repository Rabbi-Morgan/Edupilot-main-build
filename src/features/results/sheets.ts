// Score entry (Figma A07.8 list, A07.1 score grid, A07.19 early-years rubric grid).
// A sheet = one subject of one class arm for the open term. The teacher saves drafts, then
// submits; a submitted sheet is locked for the teacher until an approver reopens the class.
// "Edit any score or comment" (Administrator) can change any sheet at any time; a change in an
// approved class clears the approval.
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { pupilSubjects, pupils, resultSheets, subjectResults } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { ForbiddenError, can, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { allArms, armInfo, armPupils, armSubjects, assertSheetAccess, openTerm, subjectName, teachingOf, type Arm } from "./access";
import { averageOf, bandFor, isMark, totalOf } from "./calc";
import { componentsLabel, isRubricLevel, keepTermScheme, rubricScale, termScheme, type Scheme } from "./schemes";
import { addHistory, approvalOf, approvedArms, clearApprovalAfterEdit, submittedSheets } from "./state";

export type SheetStatus = "not_started" | "draft" | "submitted" | "approved";

export const SHEET_STATUS_LABEL: Record<SheetStatus, string> = {
  not_started: "Not started",
  draft: "Draft",
  submitted: "Submitted",
  approved: "Approved",
};

export type SheetListRow = {
  armId: string;
  armLabel: string;
  subjectId: string;
  subjectName: string;
  pupils: number;
  components: string;
  status: SheetStatus;
};

// How many results of each sheet have been saved, to tell "Not started" from "Draft".
async function startedSheets(tx: TenantTx, termId: string, armIds: string[]): Promise<Set<string>> {
  if (armIds.length === 0) return new Set();
  const rows = await tx
    .selectDistinct({ armId: subjectResults.classArmId, subjectId: subjectResults.subjectId })
    .from(subjectResults)
    .where(and(eq(subjectResults.termId, termId), inArray(subjectResults.classArmId, armIds)));
  return new Set(rows.map((r) => `${r.armId}:${r.subjectId}`));
}

// Active pupils per arm and subject, in one query (the same pupils armPupils lists): the
// Administrator's list covers every sheet in the school, 2,400 in a large one.
async function sheetPupilCounts(tx: TenantTx, armIds: string[]): Promise<Map<string, number>> {
  if (armIds.length === 0) return new Map();
  const rows = await tx
    .select({ armId: pupils.classArmId, subjectId: pupilSubjects.subjectId, n: sql<number>`count(*)::int` })
    .from(pupils)
    .innerJoin(pupilSubjects, eq(pupilSubjects.pupilId, pupils.id))
    .where(and(eq(pupils.status, "active"), inArray(pupils.classArmId, armIds)))
    .groupBy(pupils.classArmId, pupilSubjects.subjectId);
  return new Map(rows.map((r) => [`${r.armId}:${r.subjectId}`, r.n]));
}

// The sheets of some class arms (every subject the arm takes), with their status.
export async function sheetsOf(tx: TenantTx, termId: string, arms: Arm[], only?: (armId: string, subjectId: string) => boolean) {
  const ids = arms.map((a) => a.id);
  const [subjectsByArm, submitted, started, approved, counts] = await Promise.all([
    armSubjects(tx, ids),
    submittedSheets(tx, termId, ids),
    startedSheets(tx, termId, ids),
    approvedArms(tx, termId),
    sheetPupilCounts(tx, ids),
  ]);
  const schemes = new Map<string, Scheme>();
  const rows: SheetListRow[] = [];
  for (const arm of arms) {
    if (!schemes.has(arm.level)) schemes.set(arm.level, await termScheme(tx, termId, arm.level));
    for (const subject of subjectsByArm.get(arm.id) ?? []) {
      if (only && !only(arm.id, subject.id)) continue;
      const key = `${arm.id}:${subject.id}`;
      const status: SheetStatus = approved.has(arm.id)
        ? "approved"
        : submitted.has(key)
          ? "submitted"
          : started.has(key)
            ? "draft"
            : "not_started";
      rows.push({
        armId: arm.id,
        armLabel: arm.label,
        subjectId: subject.id,
        subjectName: subject.name,
        pupils: counts.get(key) ?? 0,
        components: componentsLabel(schemes.get(arm.level)!.components),
        status,
      });
    }
  }
  return rows;
}

// Figma A07.8: "Only your assignments are listed." Plus a class comment row for a class teacher.
export async function listMySheets(actor: Actor, db: Db = getDb()) {
  if (!can(actor, "scores.enter") && !can(actor, "results.edit_any") && !can(actor, "results.approve")) {
    throw new ForbiddenError("scores.enter");
  }
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const teaching = await teachingOf(tx, actor.userId);
      const canEnter = can(actor, "scores.enter");
      const arms = (await allArms(tx)).filter(
        (a) => canEnter && (teaching.classArms.has(a.id) || [...teaching.subjectArms].some((k) => k.startsWith(`${a.id}:`))),
      );
      const sheets = await sheetsOf(
        tx,
        term.id,
        arms,
        (armId, subjectId) => teaching.classArms.has(armId) || teaching.subjectArms.has(`${armId}:${subjectId}`),
      );
      const classCommentArms = canEnter ? arms.filter((a) => teaching.classArms.has(a.id)) : [];
      return { term, sheets, classCommentArms };
    },
    db,
  );
}

export type SheetRow = {
  pupilId: string;
  name: string;
  marks: Record<string, number>;
  total: number | null;
  grade: string;
  remark: string;
  rubricLevel: number | null;
  comment: string;
};

export async function getSheet(actor: Actor, armId: string, subjectId: string, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const { editable: allowed } = await assertSheetAccess(tx, actor, armId, subjectId, "view");
      const arm = await armInfo(tx, armId);
      const subject = await subjectName(tx, subjectId);
      const scheme = await termScheme(tx, term.id, arm.level);
      const rubric = isRubricLevel(arm.level) ? await rubricScale(tx) : [];
      const pupils = await armPupils(tx, armId, subjectId);
      const saved = await resultsOf(tx, term.id, subjectId, pupils.map((p) => p.id));
      const [sheet] = await tx
        .select({ status: resultSheets.status })
        .from(resultSheets)
        .where(and(eq(resultSheets.termId, term.id), eq(resultSheets.classArmId, armId), eq(resultSheets.subjectId, subjectId)));
      const approval = await approvalOf(tx, term.id, armId);
      const status: SheetStatus = approval ? "approved" : sheet?.status === "submitted" ? "submitted" : saved.size ? "draft" : "not_started";
      const rows: SheetRow[] = pupils.map((p) => {
        const r = saved.get(p.id);
        const marks = r?.marks ?? {};
        const total = totalOf(marks, scheme.components);
        const band = bandFor(total, scheme.bands);
        return {
          pupilId: p.id,
          name: p.name,
          marks,
          total,
          grade: band?.grade ?? "",
          remark: band?.remark ?? "",
          rubricLevel: r?.rubricLevel ?? null,
          comment: r?.comment ?? "",
        };
      });
      const editAny = can(actor, "results.edit_any");
      return {
        term,
        arm,
        subject,
        scheme,
        rubric,
        rows,
        status,
        approval,
        // A teacher edits a draft; "Edit any score or comment" edits at any time.
        editable: allowed && (editAny || status === "draft" || status === "not_started"),
        canSubmit: allowed && (status === "draft" || status === "not_started"),
        average: averageOf(rows.map((r) => r.total)),
        scored: rubric.length ? rows.filter((r) => r.rubricLevel !== null).length : rows.filter((r) => r.total !== null).length,
      };
    },
    db,
  );
}

async function resultsOf(tx: TenantTx, termId: string, subjectId: string, pupilIds: string[]) {
  if (pupilIds.length === 0) return new Map<string, typeof subjectResults.$inferSelect>();
  const rows = await tx
    .select()
    .from(subjectResults)
    .where(and(eq(subjectResults.termId, termId), eq(subjectResults.subjectId, subjectId), inArray(subjectResults.pupilId, pupilIds)));
  return new Map(rows.map((r) => [r.pupilId, r]));
}

export type SheetRowInput = { pupilId: string; marks: Record<string, string>; rubricLevel: string; comment: string };

// Postgres stores jsonb keys in its own order, so compare mark by mark, not as text.
function sameMarks(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
}

function describe(scheme: Scheme, rubric: { position: number; label: string }[], r: { marks: Record<string, number>; rubricLevel: number | null; comment: string }) {
  const parts = rubric.length
    ? [rubric.find((l) => l.position === r.rubricLevel)?.label ?? "no level"]
    : scheme.components.map((c) => `${c.name} ${r.marks[c.key] ?? "–"}`);
  return r.comment ? `${parts.join(", ")}; "${r.comment}"` : parts.join(", ");
}

export async function saveSheet(
  actor: Actor,
  input: { armId: string; subjectId: string; rows: SheetRowInput[]; submit: boolean },
  db: Db = getDb(),
): Promise<{ changed: number }> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const { editable: allowed } = await assertSheetAccess(tx, actor, input.armId, input.subjectId, "edit");
      if (!allowed) throw new InputError("You cannot edit this sheet.");
      const arm = await armInfo(tx, input.armId);
      const subject = await subjectName(tx, input.subjectId);
      const editAny = can(actor, "results.edit_any");
      const approval = await approvalOf(tx, term.id, arm.id);
      const [sheet] = await tx
        .select({ status: resultSheets.status })
        .from(resultSheets)
        .where(and(eq(resultSheets.termId, term.id), eq(resultSheets.classArmId, arm.id), eq(resultSheets.subjectId, input.subjectId)));
      const locked = Boolean(approval) || sheet?.status === "submitted";
      if (locked && !editAny) {
        throw new InputError(
          approval
            ? "These results are approved. Ask an approver to reopen the class to change them."
            : "This sheet is submitted. Ask an approver to reopen the class to change it.",
        );
      }
      if (input.submit && locked) throw new InputError("This sheet is already submitted.");

      const rubricMode = isRubricLevel(arm.level);
      const scheme = await keepTermScheme(tx, actor.schoolId, term.id, arm.level);
      const rubric = rubricMode ? await rubricScale(tx) : [];
      const pupils = await armPupils(tx, arm.id, input.subjectId);
      const byId = new Map(pupils.map((p) => [p.id, p]));
      const before = await resultsOf(tx, term.id, input.subjectId, pupils.map((p) => p.id));

      const cleaned = input.rows.map((row) => {
        const pupil = byId.get(row.pupilId);
        if (!pupil) throw new InputError("A pupil on this sheet is not in this class any more. Reload the page.");
        const marks: Record<string, number> = {};
        for (const c of scheme.components) {
          const text = (row.marks[c.key] ?? "").trim();
          if (!text) continue;
          const mark = Number(text);
          if (!isMark(mark, c.max)) {
            throw new InputError(`${pupil.name}, ${c.name}: enter a mark from 0 to ${c.max} (whole or half marks).`);
          }
          marks[c.key] = mark;
        }
        let rubricLevel: number | null = null;
        if (rubricMode && row.rubricLevel) {
          rubricLevel = Number(row.rubricLevel);
          if (!rubric.some((l) => l.position === rubricLevel)) throw new InputError(`${pupil.name}: choose a level from the list.`);
        }
        const comment = row.comment.trim();
        if (comment.length > 300) throw new InputError(`${pupil.name}: keep the comment to 300 characters.`);
        return { pupil, marks, rubricLevel, comment };
      });

      if (input.submit) {
        // Plan S7: early years needs a level and a comment for every subject; scored subjects
        // need every component.
        for (const row of cleaned) {
          if (rubricMode && (row.rubricLevel === null || !row.comment)) {
            throw new InputError(`${row.pupil.name} needs a level and a comment before you submit.`);
          }
          if (!rubricMode && totalOf(row.marks, scheme.components) === null) {
            throw new InputError(`${row.pupil.name} is missing a mark. Enter every mark before you submit.`);
          }
        }
        if (cleaned.length < pupils.length) throw new InputError("Every pupil on the sheet needs results before you submit.");
      }

      const changes: { name: string; was: string; now: string }[] = [];
      const rowsToWrite: (typeof subjectResults.$inferInsert)[] = [];
      for (const row of cleaned) {
        const old = before.get(row.pupil.id);
        const was = old ? { marks: old.marks, rubricLevel: old.rubricLevel, comment: old.comment } : null;
        const now = { marks: row.marks, rubricLevel: row.rubricLevel, comment: row.comment };
        const same = was && sameMarks(was.marks, now.marks) && was.rubricLevel === now.rubricLevel && was.comment === now.comment;
        const empty = !was && Object.keys(now.marks).length === 0 && now.rubricLevel === null && !now.comment;
        if (same || empty) continue;
        rowsToWrite.push({
          schoolId: actor.schoolId,
          termId: term.id,
          pupilId: row.pupil.id,
          subjectId: input.subjectId,
          classArmId: arm.id,
          ...now,
          updatedBy: actor.userId,
          updatedAt: new Date(),
        });
        changes.push({ name: row.pupil.name, was: was ? describe(scheme, rubric, was) : "nothing", now: describe(scheme, rubric, now) });
      }
      // One statement for the whole class, not one per pupil: each trip to the database counts
      // when a teacher saves 35 pupils. `excluded` is the row that was about to be inserted.
      if (rowsToWrite.length > 0) {
        await tx
          .insert(subjectResults)
          .values(rowsToWrite)
          .onConflictDoUpdate({
            target: [subjectResults.termId, subjectResults.pupilId, subjectResults.subjectId],
            set: {
              marks: sql`excluded.marks`,
              rubricLevel: sql`excluded.rubric_level`,
              comment: sql`excluded.comment`,
              classArmId: sql`excluded.class_arm_id`,
              updatedBy: sql`excluded.updated_by`,
              updatedAt: sql`excluded.updated_at`,
            },
          });
      }

      const label = `${arm.label} ${subject}`;
      if (changes.length > 0) {
        await auditAs(tx, actor, {
          action: "scores.saved",
          summary: `Saved ${subject} results for ${arm.label} (${changes.length} pupil${changes.length === 1 ? "" : "s"})`,
          recordType: "result_sheet",
          recordId: `${arm.id}:${input.subjectId}`,
          recordLabel: label,
          oldValue: Object.fromEntries(changes.map((c) => [c.name, c.was])),
          newValue: Object.fromEntries(changes.map((c) => [c.name, c.now])),
        });
        if (approval) await clearApprovalAfterEdit(tx, actor, term.id, arm, subject);
      }

      if (input.submit) {
        const values = { status: "submitted" as const, submittedBy: actor.userId, submittedAt: new Date() };
        await tx
          .insert(resultSheets)
          .values({ schoolId: actor.schoolId, termId: term.id, classArmId: arm.id, subjectId: input.subjectId, ...values })
          .onConflictDoUpdate({ target: [resultSheets.termId, resultSheets.classArmId, resultSheets.subjectId], set: values });
        await addHistory(tx, actor, { termId: term.id, armId: arm.id, action: "submitted", detail: `${subject} sent for approval` });
        await auditAs(tx, actor, {
          action: "scores.submitted",
          summary: `Submitted ${subject} results for ${arm.label}`,
          recordType: "result_sheet",
          recordId: `${arm.id}:${input.subjectId}`,
          recordLabel: label,
          oldValue: { status: "draft" },
          newValue: { status: "submitted" },
        });
      }
      return { changed: changes.length };
    },
    db,
  );
}
