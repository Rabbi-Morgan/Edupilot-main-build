// The approval state of results: which sheets are submitted, which class arms are approved, and
// the history behind them (Figma A07.12). Shared by sheets, comments and approval.
import { and, eq, inArray } from "drizzle-orm";
import { classApprovals, resultHistory, resultSheets, users } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import type { Actor } from "@/features/permissions/actor";
import { formatDateTime } from "@/lib/format";
import type { Arm } from "./access";

export type Approval = { by: string; at: string } | null;

export async function approvalOf(tx: TenantTx, termId: string, armId: string): Promise<Approval> {
  const [row] = await tx
    .select({ at: classApprovals.approvedAt, by: users.fullName })
    .from(classApprovals)
    .leftJoin(users, eq(users.id, classApprovals.approvedBy))
    .where(and(eq(classApprovals.termId, termId), eq(classApprovals.classArmId, armId)));
  return row ? { by: row.by ?? "a former user", at: formatDateTime(row.at) } : null;
}

export async function approvedArms(tx: TenantTx, termId: string): Promise<Set<string>> {
  const rows = await tx.select({ armId: classApprovals.classArmId }).from(classApprovals).where(eq(classApprovals.termId, termId));
  return new Set(rows.map((r) => r.armId));
}

// "armId:subjectId" → submitted?
export async function submittedSheets(tx: TenantTx, termId: string, armIds: string[]): Promise<Set<string>> {
  if (armIds.length === 0) return new Set();
  const rows = await tx
    .select({ armId: resultSheets.classArmId, subjectId: resultSheets.subjectId })
    .from(resultSheets)
    .where(and(eq(resultSheets.termId, termId), inArray(resultSheets.classArmId, armIds), eq(resultSheets.status, "submitted")));
  return new Set(rows.map((r) => `${r.armId}:${r.subjectId}`));
}

export async function addHistory(
  tx: TenantTx,
  actor: Actor,
  entry: { termId: string; armId: string; action: "submitted" | "approved" | "reopened" | "edited"; detail: string },
) {
  await tx.insert(resultHistory).values({
    schoolId: actor.schoolId,
    termId: entry.termId,
    classArmId: entry.armId,
    action: entry.action,
    detail: entry.detail,
    byUser: actor.userId,
  });
}

// Figma A07.12: "Editing after approval clears the approval." Called by an edit that changed
// something in an approved class; the class must be approved again.
export async function clearApprovalAfterEdit(tx: TenantTx, actor: Actor, termId: string, arm: Arm, what: string) {
  const deleted = await tx
    .delete(classApprovals)
    .where(and(eq(classApprovals.termId, termId), eq(classApprovals.classArmId, arm.id)))
    .returning({ armId: classApprovals.classArmId });
  if (deleted.length === 0) return;
  await addHistory(tx, actor, { termId, armId: arm.id, action: "edited", detail: `${what} changed after approval; approval cleared` });
  await auditAs(tx, actor, {
    action: "results.approval_cleared",
    summary: `${arm.label} results need approval again: ${what} changed after approval`,
    recordType: "class_results",
    recordId: arm.id,
    recordLabel: arm.label,
    oldValue: { approved: true },
    newValue: { approved: false },
  });
}
