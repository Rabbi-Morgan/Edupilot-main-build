// Term comments on each pupil (owner's choice for S7: the core three; subject comments are on
// the score sheet). Class teacher comment: Figma A07.11, the class teacher of the arm.
// Head of School comment: Figma A07.21, "Approve results" holders. "Edit any score or comment"
// can change both. A class teacher comment changed after approval clears the approval; the Head
// of School comment does not, because the approvers write it themselves.
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { pupilComments } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { ForbiddenError, can, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { armInfo, armPupils, canEditClassComments, openTerm, teachingOf } from "./access";
import { approvalOf, clearApprovalAfterEdit } from "./state";

type Field = "classTeacherComment" | "headComment";

export type CommentRow = { pupilId: string; name: string; classTeacherComment: string; headComment: string };

async function commentRows(tx: TenantTx, termId: string, armId: string): Promise<CommentRow[]> {
  const pupils = await armPupils(tx, armId, null);
  const saved = pupils.length
    ? await tx
        .select()
        .from(pupilComments)
        .where(and(eq(pupilComments.termId, termId), inArray(pupilComments.pupilId, pupils.map((p) => p.id))))
    : [];
  return pupils.map((p) => {
    const row = saved.find((s) => s.pupilId === p.id);
    return { pupilId: p.id, name: p.name, classTeacherComment: row?.classTeacherComment ?? "", headComment: row?.headComment ?? "" };
  });
}

function canWriteHead(actor: Actor) {
  return can(actor, "results.approve") || can(actor, "results.edit_any");
}

export async function getComments(actor: Actor, armId: string, field: Field, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const arm = await armInfo(tx, armId);
      const approval = await approvalOf(tx, term.id, armId);
      let editable: boolean;
      if (field === "headComment") {
        if (!canWriteHead(actor)) throw new ForbiddenError("results.approve");
        editable = true;
      } else {
        const own = canEditClassComments(actor, await teachingOf(tx, actor.userId), armId);
        if (!own && !can(actor, "results.approve")) throw new ForbiddenError("scores.enter, own class only");
        editable = own && (!approval || can(actor, "results.edit_any"));
      }
      return { term, arm, approval, editable, rows: await commentRows(tx, term.id, armId) };
    },
    db,
  );
}

export async function saveComments(
  actor: Actor,
  input: { armId: string; field: Field; comments: { pupilId: string; comment: string }[] },
  db: Db = getDb(),
): Promise<{ changed: number }> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await openTerm(tx);
      const arm = await armInfo(tx, input.armId);
      const approval = await approvalOf(tx, term.id, arm.id);
      const head = input.field === "headComment";
      if (head) {
        if (!canWriteHead(actor)) throw new ForbiddenError("results.approve");
      } else {
        if (!canEditClassComments(actor, await teachingOf(tx, actor.userId), arm.id)) {
          throw new ForbiddenError("scores.enter, own class only");
        }
        if (approval && !can(actor, "results.edit_any")) {
          throw new InputError("These results are approved. Ask an approver to reopen the class to change the comments.");
        }
      }
      const before = await commentRows(tx, term.id, arm.id);
      const byId = new Map(before.map((r) => [r.pupilId, r]));
      const changes: { name: string; was: string; now: string }[] = [];
      for (const c of input.comments) {
        const row = byId.get(c.pupilId);
        if (!row) throw new InputError("A pupil on this page is not in this class any more. Reload the page.");
        const now = c.comment.trim();
        if (now.length > 500) throw new InputError(`${row.name}: keep the comment to 500 characters.`);
        const was = row[input.field];
        if (now === was) continue;
        const set = { [input.field]: now, updatedAt: new Date() };
        await tx
          .insert(pupilComments)
          .values({ schoolId: actor.schoolId, termId: term.id, pupilId: c.pupilId, ...set })
          .onConflictDoUpdate({ target: [pupilComments.termId, pupilComments.pupilId], set });
        changes.push({ name: row.name, was, now });
      }
      if (changes.length > 0) {
        const what = head ? "Head of School comments" : "Class teacher comments";
        await auditAs(tx, actor, {
          action: head ? "head_comments.saved" : "class_comments.saved",
          summary: `Saved ${what.toLowerCase()} for ${arm.label} (${changes.length} pupil${changes.length === 1 ? "" : "s"})`,
          recordType: "pupil_comments",
          recordId: arm.id,
          recordLabel: arm.label,
          oldValue: Object.fromEntries(changes.map((c) => [c.name, c.was])),
          newValue: Object.fromEntries(changes.map((c) => [c.name, c.now])),
        });
        if (!head && approval) await clearApprovalAfterEdit(tx, actor, term.id, arm, what);
      }
      return { changed: changes.length };
    },
    db,
  );
}
