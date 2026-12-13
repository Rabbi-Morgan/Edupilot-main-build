// Results approval (Figma A07.2 list, A07.12 class page with history). Owner's choice for S7:
// each subject teacher submits their subject; an approver ("Approve results": Director,
// Management) approves the whole class arm once every subject is in, or reopens it with a
// reason, which sends every subject of the class back to draft. Single stage: one approval.
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { armClassTeachers, classApprovals, resultHistory, resultSheets, staff, subjectResults, subjectTeachers, users } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { ForbiddenError, assertCan, can, type Actor } from "@/features/permissions/actor";
import { formatDateTime } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { allArms, armInfo, armSubjects, openTerm, type Arm } from "./access";
import { averageOf, totalOf } from "./calc";
import { termScheme } from "./schemes";
import { addHistory, approvalOf, approvedArms, submittedSheets } from "./state";
import { signaturesForApproval } from "@/features/signatures/service";

export type ClassStatus = "approved" | "ready" | "missing" | "not_started";

export const CLASS_STATUS_LABEL: Record<ClassStatus, string> = {
  approved: "Approved",
  ready: "Ready to approve",
  missing: "Scores missing",
  not_started: "Not started",
};

// The approval pages are for approvers and for "Edit any score or comment" (who can look and
// edit, but not approve).
function assertCanSeeApproval(actor: Actor) {
  if (!can(actor, "results.approve") && !can(actor, "results.edit_any")) throw new ForbiddenError("results.approve");
}

// Mean of every complete subject total in the arm this term (Figma A07.2 "Average").
async function armAverages(tx: TenantTx, termId: string, arms: Arm[]): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  if (arms.length === 0) return out;
  const rows = await tx
    .select({ armId: subjectResults.classArmId, marks: subjectResults.marks })
    .from(subjectResults)
    .where(and(eq(subjectResults.termId, termId), inArray(subjectResults.classArmId, arms.map((a) => a.id))));
  // Grouped once and one scheme per level: a large school has 240 arms and 120,000 results.
  const byArm = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!r.armId) continue;
    const list = byArm.get(r.armId);
    if (list) list.push(r);
    else byArm.set(r.armId, [r]);
  }
  const schemes = new Map<string, Awaited<ReturnType<typeof termScheme>>>();
  for (const arm of arms) {
    if (!schemes.has(arm.level)) schemes.set(arm.level, await termScheme(tx, termId, arm.level));
    const components = schemes.get(arm.level)!.components;
    out.set(arm.id, averageOf((byArm.get(arm.id) ?? []).map((r) => totalOf(r.marks, components))));
  }
  return out;
}

function classStatus(approved: boolean, inCount: number, subjectCount: number): ClassStatus {
  if (approved) return "approved";
  if (subjectCount > 0 && inCount === subjectCount) return "ready";
  return inCount > 0 ? "missing" : "not_started";
}

export type ApprovalRow = {
  arm: Arm;
  classTeacher: string;
  subjectsIn: number;
  subjects: number;
  average: number | null;
  status: ClassStatus;
};

// `averages` false skips each class's average (the home dashboard only needs the statuses, and
// averaging a large school's 120,000 results is most of the work).
async function approvalRows(tx: TenantTx, termId: string, averages = true): Promise<ApprovalRow[]> {
  const arms = await allArms(tx);
  const subjectsByArm = await armSubjects(tx, arms.map((a) => a.id));
  // Class arms with no pupils have nothing to approve.
  const withPupils = arms.filter((a) => (subjectsByArm.get(a.id) ?? []).length > 0);
  const [submitted, approved, averageByArm, teachers] = await Promise.all([
    submittedSheets(tx, termId, withPupils.map((a) => a.id)),
    approvedArms(tx, termId),
    averages ? armAverages(tx, termId, withPupils) : new Map<string, number | null>(),
    tx.select({ armId: armClassTeachers.classArmId, name: staff.fullName }).from(armClassTeachers).innerJoin(staff, eq(staff.id, armClassTeachers.staffId)),
  ]);
  const teacherOf = new Map(teachers.map((t) => [t.armId, t.name]));
  return withPupils.map((arm) => {
    const list = subjectsByArm.get(arm.id) ?? [];
    const inCount = list.filter((s) => submitted.has(`${arm.id}:${s.id}`)).length;
    return {
      arm,
      classTeacher: teacherOf.get(arm.id) ?? "",
      subjectsIn: inCount,
      subjects: list.length,
      average: averageByArm.get(arm.id) ?? null,
      status: classStatus(approved.has(arm.id), inCount, list.length),
    };
  });
}

export async function listApprovals(actor: Actor, db: Db = getDb(), options: { averages?: boolean } = {}) {
  assertCanSeeApproval(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      return { term, rows: await approvalRows(tx, term.id, options.averages ?? true), canApprove: can(actor, "results.approve") };
    },
    db,
  );
}

export async function getClassResults(actor: Actor, armId: string, db: Db = getDb()) {
  assertCanSeeApproval(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const arm = await armInfo(tx, armId);
      const list = (await armSubjects(tx, [armId])).get(armId) ?? [];
      const sheets = await tx
        .select({ subjectId: resultSheets.subjectId, status: resultSheets.status, by: users.fullName, at: resultSheets.submittedAt })
        .from(resultSheets)
        .leftJoin(users, eq(users.id, resultSheets.submittedBy))
        .where(and(eq(resultSheets.termId, term.id), eq(resultSheets.classArmId, armId)));
      const teachers = await tx
        .select({ subjectId: subjectTeachers.subjectId, name: staff.fullName })
        .from(subjectTeachers)
        .innerJoin(staff, eq(staff.id, subjectTeachers.staffId))
        .where(eq(subjectTeachers.classArmId, armId));
      const scheme = await termScheme(tx, term.id, arm.level);
      const results = await tx
        .select({ subjectId: subjectResults.subjectId, marks: subjectResults.marks })
        .from(subjectResults)
        .where(and(eq(subjectResults.termId, term.id), eq(subjectResults.classArmId, armId)));
      const approval = await approvalOf(tx, term.id, armId);
      const subjects = list.map((s) => {
        const sheet = sheets.find((x) => x.subjectId === s.id && x.status === "submitted");
        return {
          id: s.id,
          name: s.name,
          teacher: teachers.find((t) => t.subjectId === s.id)?.name ?? "",
          submitted: Boolean(sheet),
          submittedBy: sheet?.by ?? "",
          submittedAt: sheet?.at ? formatDateTime(sheet.at) : "",
          average: averageOf(results.filter((r) => r.subjectId === s.id).map((r) => totalOf(r.marks, scheme.components))),
        };
      });
      const history = await tx
        .select({ action: resultHistory.action, detail: resultHistory.detail, by: users.fullName, at: resultHistory.createdAt })
        .from(resultHistory)
        .leftJoin(users, eq(users.id, resultHistory.byUser))
        .where(and(eq(resultHistory.termId, term.id), eq(resultHistory.classArmId, armId)))
        .orderBy(desc(resultHistory.createdAt));
      const inCount = subjects.filter((s) => s.submitted).length;
      return {
        term,
        arm,
        subjects,
        approval,
        status: classStatus(Boolean(approval), inCount, subjects.length),
        history: history.map((h) => ({ ...h, by: h.by ?? "a former user", at: formatDateTime(h.at) })),
        canApprove: can(actor, "results.approve"),
      };
    },
    db,
  );
}

async function approveOne(tx: TenantTx, actor: Actor, termId: string, arm: Arm) {
  if (await approvalOf(tx, termId, arm.id)) throw new InputError(`${arm.label} is already approved.`);
  const list = (await armSubjects(tx, [arm.id])).get(arm.id) ?? [];
  if (list.length === 0) throw new InputError(`${arm.label} has no pupils with subjects.`);
  const submitted = await submittedSheets(tx, termId, [arm.id]);
  const missing = list.filter((s) => !submitted.has(`${arm.id}:${s.id}`)).map((s) => s.name);
  if (missing.length > 0) {
    throw new InputError(`${arm.label} cannot be approved until every subject is submitted. Missing: ${missing.join(", ")}.`);
  }
  // S22: the class teacher's and the Director's signatures are frozen onto the cards now.
  const signed = await signaturesForApproval(tx, arm.id, actor);
  await tx.insert(classApprovals).values({ schoolId: actor.schoolId, termId, classArmId: arm.id, approvedBy: actor.userId, ...signed });
  await addHistory(tx, actor, { termId, armId: arm.id, action: "approved", detail: `All ${list.length} subjects approved` });
  await auditAs(tx, actor, {
    action: "results.approved",
    summary: `Approved ${arm.label} results`,
    recordType: "class_results",
    recordId: arm.id,
    recordLabel: arm.label,
    oldValue: { approved: false },
    newValue: { approved: true, subjects: list.map((s) => s.name) },
  });
}

export async function approveClass(actor: Actor, armId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "results.approve");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      await approveOne(tx, actor, term.id, await armInfo(tx, armId));
    },
    db,
  );
}

// Figma A07.2 "Approve all complete": every class arm whose subjects are all in.
export async function approveAllComplete(actor: Actor, db: Db = getDb()): Promise<number> {
  assertCan(actor, "results.approve");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const ready = (await approvalRows(tx, term.id)).filter((r) => r.status === "ready");
      for (const row of ready) await approveOne(tx, actor, term.id, row.arm);
      return ready.length;
    },
    db,
  );
}

// Figma A07.12: "Reopening needs a reason. Reopening sends the class back to the teacher."
export async function reopenClass(actor: Actor, armId: string, reason: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "results.approve");
  const why = reason.trim();
  if (!why) throw new InputError("Enter the reason for reopening. It is shown in the history and to the teacher.");
  if (why.length > 300) throw new InputError("Keep the reason to 300 characters.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const arm = await armInfo(tx, armId);
      const wasApproved = Boolean(await approvalOf(tx, term.id, arm.id));
      const reopened = await tx
        .update(resultSheets)
        .set({ status: "draft" })
        .where(and(eq(resultSheets.termId, term.id), eq(resultSheets.classArmId, arm.id), eq(resultSheets.status, "submitted")))
        .returning({ subjectId: resultSheets.subjectId });
      if (!wasApproved && reopened.length === 0) throw new InputError(`Nothing in ${arm.label} is submitted, so there is nothing to reopen.`);
      await tx.delete(classApprovals).where(and(eq(classApprovals.termId, term.id), eq(classApprovals.classArmId, arm.id)));
      await addHistory(tx, actor, { termId: term.id, armId: arm.id, action: "reopened", detail: why });
      await auditAs(tx, actor, {
        action: "results.reopened",
        summary: `Reopened ${arm.label} results: ${why}`,
        recordType: "class_results",
        recordId: arm.id,
        recordLabel: arm.label,
        oldValue: { approved: wasApproved, submittedSubjects: reopened.length },
        newValue: { approved: false, reason: why },
      });
    },
    db,
  );
}
