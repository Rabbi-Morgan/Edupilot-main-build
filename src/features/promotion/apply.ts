// Applying promotion, undoing it, and locking it (plan S14: "apply promotion; reversible until
// locked"). All Director only (owner's answer). Applying is one transaction: every pupil moves,
// or none does.
//   Promote  → the chosen arm of the next class. A new level gets that level's subjects.
//   Graduate → "promote" in a class that graduates: status "graduated", class kept for history.
//   Repeat   → the chosen arm of the same class.
// History is kept: results keep the arm they were entered in (S7), and each promotion_pupils
// row keeps where the pupil came from and what they were before, which is what undo restores.
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { promotionPupils, promotionRuns, pupils, pupilSubjects } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { giveLevelSubjects } from "@/features/pupils/pupils";
import type { Level } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";
import { finalOutcome, mayUndo } from "./rules";
import { armsAndSteps, assertDraft, runOf, sessionsOrThrow } from "./shared";

async function loadRun(tx: TenantTx) {
  const { session, next } = await sessionsOrThrow(tx);
  return { session, next, run: await runOf(tx, session.id) };
}

export async function applyPromotion(actor: Actor, db: Db = getDb()): Promise<{ promoted: number; repeated: number; graduated: number }> {
  assertCan(actor, "promotion.decide");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { session, next, run } = await loadRun(tx);
      assertDraft(run);
      if (session.terms.find((t) => t.number === 3)?.status !== "closed") {
        throw new InputError("Close the third term first. Until then the proposal is a preview.");
      }
      if (!next) throw new InputError("Create the next session first, so pupils have somewhere to move to.");

      const ctx = await armsAndSteps(tx);
      const armById = new Map(ctx.arms.map((a) => [a.id, a]));
      const rows = await tx.select().from(promotionPupils).where(eq(promotionPupils.runId, run.id));
      if (rows.length === 0) throw new InputError("The proposal has no pupils.");
      const current = new Map(
        (await tx.select({ id: pupils.id, armId: pupils.classArmId, status: pupils.status }).from(pupils).where(inArray(pupils.id, rows.map((r) => r.pupilId)))).map((p) => [p.id, p]),
      );

      // Check everything before changing anything.
      for (const row of rows) {
        const pupil = current.get(row.pupilId);
        if (!pupil || pupil.status !== "active" || pupil.armId !== row.fromArmId) {
          throw new InputError("Some pupils changed class or left since the proposal. Update the proposal first.");
        }
        const fromArm = armById.get(row.fromArmId ?? "");
        const step = fromArm ? ctx.steps.get(fromArm.classId) : undefined;
        if (!fromArm || !step || (!step.graduates && !step.nextClassId)) {
          throw new InputError(`Set where ${fromArm?.className ?? "every class"} moves to on the Rules page first.`);
        }
        const outcome = finalOutcome(row);
        if (outcome === "decide") throw new InputError("Some pupils still need a decision from the Director.");
        if (!(outcome === "promote" && step.graduates) && !row.toArmId) throw new InputError("Choose the next arm for every pupil.");
      }

      // A few bulk statements rather than several per pupil: a school of 2,000 pupils applies
      // in one short transaction.
      const ids = rows.map((r) => r.pupilId);
      const subjectRows = await tx.select({ pupilId: pupilSubjects.pupilId, subjectId: pupilSubjects.subjectId }).from(pupilSubjects).where(inArray(pupilSubjects.pupilId, ids));
      const counts = { promoted: 0, repeated: 0, graduated: 0 };
      const graduates: string[] = [];
      const byArm = new Map<string, string[]>();
      const newLevel = new Map<Level, string[]>();
      const applied: (typeof promotionPupils.$inferInsert)[] = [];
      for (const row of rows) {
        const fromArm = armById.get(row.fromArmId!)!;
        const outcome = finalOutcome(row) as "promote" | "repeat";
        const graduate = outcome === "promote" && ctx.steps.get(fromArm.classId)!.graduates;
        if (graduate) {
          graduates.push(row.pupilId);
          counts.graduated++;
        } else {
          const toArm = armById.get(row.toArmId!)!;
          byArm.set(toArm.id, [...(byArm.get(toArm.id) ?? []), row.pupilId]);
          // A new level means a new set of subjects (as when a pupil's class is edited, S3).
          if (toArm.level !== fromArm.level) newLevel.set(toArm.level, [...(newLevel.get(toArm.level) ?? []), row.pupilId]);
          if (outcome === "promote") counts.promoted++;
          else counts.repeated++;
        }
        applied.push({
          ...row,
          appliedOutcome: graduate ? "graduate" : outcome,
          oldStatus: "active",
          oldSubjectIds: subjectRows.filter((r) => r.pupilId === row.pupilId).map((r) => r.subjectId),
        });
      }
      const now = new Date();
      if (graduates.length) await tx.update(pupils).set({ status: "graduated", updatedAt: now }).where(inArray(pupils.id, graduates));
      for (const [armId, pupilIds] of byArm) await tx.update(pupils).set({ classArmId: armId, updatedAt: now }).where(inArray(pupils.id, pupilIds));
      for (const [level, pupilIds] of newLevel) {
        await tx.delete(pupilSubjects).where(inArray(pupilSubjects.pupilId, pupilIds));
        await giveLevelSubjects(tx, actor.schoolId, pupilIds, level);
      }
      // What each pupil was before, for undo: one statement for every row.
      await tx
        .insert(promotionPupils)
        .values(applied)
        .onConflictDoUpdate({
          target: [promotionPupils.runId, promotionPupils.pupilId],
          set: { appliedOutcome: sql`excluded.applied_outcome`, oldStatus: sql`excluded.old_status`, oldSubjectIds: sql`excluded.old_subject_ids` },
        });
      await tx
        .update(promotionRuns)
        .set({ status: "applied", nextSessionId: next.id, appliedAt: new Date(), appliedBy: actor.userId })
        .where(eq(promotionRuns.id, run.id));
      await auditAs(tx, actor, {
        action: "promotion.applied",
        summary: `Applied promotion ${session.name} to ${next.name}: ${counts.promoted} promoted, ${counts.repeated} repeating, ${counts.graduated} graduated`,
        recordType: "promotion_run",
        recordId: run.id,
        recordLabel: session.name,
        newValue: counts,
      });
      return counts;
    },
    db,
  );
}

export async function undoPromotion(actor: Actor, db: Db = getDb()): Promise<void> {
  assertCan(actor, "promotion.decide");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { session, next, run } = await loadRun(tx);
      if (!run || run.status === "draft") throw new InputError("Promotion has not been applied.");
      if (run.status === "locked") throw new InputError("The Director locked this promotion. It can no longer be undone.");
      const nextFirst = next?.terms.find((t) => t.number === 1)?.status ?? null;
      if (!mayUndo(run.status, nextFirst)) throw new InputError("The next session's first term has opened, so promotion can no longer be undone.");

      const rows = await tx.select().from(promotionPupils).where(and(eq(promotionPupils.runId, run.id), isNotNull(promotionPupils.appliedOutcome)));
      // Back to the arm each pupil came from (graduates too), in one statement per arm.
      const now = new Date();
      const byArm = new Map<string | null, string[]>();
      for (const row of rows) byArm.set(row.fromArmId, [...(byArm.get(row.fromArmId) ?? []), row.pupilId]);
      for (const [armId, pupilIds] of byArm) {
        await tx.update(pupils).set({ classArmId: armId, status: "active", updatedAt: now }).where(inArray(pupils.id, pupilIds));
      }
      // Subjects: only pupils whose subjects changed (a new level) get their old ones back.
      const current = await tx.select({ pupilId: pupilSubjects.pupilId, subjectId: pupilSubjects.subjectId }).from(pupilSubjects).where(inArray(pupilSubjects.pupilId, rows.map((r) => r.pupilId)));
      const changed = rows.filter((row) => {
        const old = row.oldSubjectIds ?? [];
        const have = current.filter((c) => c.pupilId === row.pupilId).map((c) => c.subjectId);
        return have.length !== old.length || have.some((id) => !old.includes(id));
      });
      if (changed.length) {
        await tx.delete(pupilSubjects).where(inArray(pupilSubjects.pupilId, changed.map((r) => r.pupilId)));
        const restore = changed.flatMap((row) => (row.oldSubjectIds ?? []).map((subjectId) => ({ schoolId: actor.schoolId, pupilId: row.pupilId, subjectId })));
        if (restore.length) await tx.insert(pupilSubjects).values(restore).onConflictDoNothing();
      }
      await tx
        .update(promotionPupils)
        .set({ appliedOutcome: null, oldStatus: null, oldSubjectIds: null })
        .where(eq(promotionPupils.runId, run.id));
      await tx.update(promotionRuns).set({ status: "draft", appliedAt: null, appliedBy: null }).where(eq(promotionRuns.id, run.id));
      await auditAs(tx, actor, {
        action: "promotion.undone",
        summary: `Undid promotion ${session.name}: ${rows.length} pupils back in their classes`,
        recordType: "promotion_run",
        recordId: run.id,
        recordLabel: session.name,
        oldValue: { status: "applied" },
        newValue: { status: "draft" },
      });
    },
    db,
  );
}

export async function lockPromotion(actor: Actor, db: Db = getDb()): Promise<void> {
  assertCan(actor, "promotion.decide");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { session, run } = await loadRun(tx);
      if (!run || run.status !== "applied") throw new InputError("Only an applied promotion can be locked.");
      await tx.update(promotionRuns).set({ status: "locked", lockedAt: new Date(), lockedBy: actor.userId }).where(eq(promotionRuns.id, run.id));
      await auditAs(tx, actor, {
        action: "promotion.locked",
        summary: `Locked promotion ${session.name}`,
        recordType: "promotion_run",
        recordId: run.id,
        recordLabel: session.name,
        oldValue: { status: "applied" },
        newValue: { status: "locked" },
      });
    },
    db,
  );
}
