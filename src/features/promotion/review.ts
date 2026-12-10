// Reading and reviewing the proposal (Figma A10.d1 Promotion run, A10.d2 Class review).
// Management (Administrator, Director, Administration) arranges next arms and confirms classes;
// only the Director changes an outcome, always with a reason, which goes to the audit log.
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classApprovals, promotionArmReviews, promotionPupils, pupils, type PromotionOutcome, type PromotionRunStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { defaultArm, finalOutcome, mayUndo, OUTCOME_LABEL, termsNote } from "./rules";
import { armChoices, armsAndSteps, assertDraft, promotionSessions, runOf, sessionsOrThrow } from "./shared";

export type ArmRow = {
  id: string;
  name: string;
  pupils: number;
  promote: number;
  repeat: number;
  decide: number;
  movesTo: string | null;
  graduates: boolean;
  reviewed: boolean;
};

export type PromotionOverview = {
  sessionName: string;
  nextSession: { id: string; name: string; firstTermStatus: string } | null;
  run: { id: string; status: PromotionRunStatus; proposedAt: Date; appliedAt: Date | null; lockedAt: Date | null } | null;
  // Third term closed: until then the page is a preview and cannot be applied.
  sessionEnded: boolean;
  // How many class arms have approved results for each term (for the "2 of 3 terms" note).
  approvedTerms: { number: number; arms: number }[];
  mayUndo: boolean;
  arms: ArmRow[];
  totals: { pupils: number; promote: number; repeat: number; decide: number; graduate: number; arms: number };
  // Classes with pupils whose "moves to" is not set on the Rules page.
  missingSteps: string[];
};

export async function getPromotion(actor: Actor, db: Db = getDb()): Promise<PromotionOverview | null> {
  assertCan(actor, "promotion.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const found = await promotionSessions(tx);
      if (!found) return null;
      const { session, next } = found;
      const run = await runOf(tx, session.id);
      const ctx = await armsAndSteps(tx);
      const rows = run ? await tx.select().from(promotionPupils).where(eq(promotionPupils.runId, run.id)) : [];
      const reviewed = new Set(run ? (await tx.select().from(promotionArmReviews).where(eq(promotionArmReviews.runId, run.id))).map((r) => r.armId) : []);
      const approvals = await tx.select().from(classApprovals).where(inArray(classApprovals.termId, session.terms.map((t) => t.id)));

      const arms: ArmRow[] = ctx.arms
        .map((arm) => {
          const own = rows.filter((r) => r.fromArmId === arm.id);
          const count = (o: string) => own.filter((r) => finalOutcome(r) === o).length;
          const step = ctx.steps.get(arm.classId);
          return {
            id: arm.id,
            name: arm.name,
            pupils: own.length,
            promote: count("promote"),
            repeat: count("repeat"),
            decide: count("decide"),
            movesTo: ctx.movesTo(arm.classId),
            graduates: step?.graduates ?? false,
            reviewed: reviewed.has(arm.id),
          };
        })
        .filter((a) => a.pupils > 0);
      const sum = (key: "pupils" | "promote" | "repeat" | "decide") => arms.reduce((n, a) => n + a[key], 0);
      const nextFirst = next?.terms.find((t) => t.number === 1)?.status ?? null;
      return {
        sessionName: session.name,
        nextSession: next ? { id: next.id, name: next.name, firstTermStatus: nextFirst ?? "upcoming" } : null,
        run: run ? { id: run.id, status: run.status, proposedAt: run.proposedAt, appliedAt: run.appliedAt, lockedAt: run.lockedAt } : null,
        sessionEnded: session.terms.find((t) => t.number === 3)?.status === "closed",
        approvedTerms: session.terms.map((t) => ({ number: t.number, arms: approvals.filter((a) => a.termId === t.id).length })),
        mayUndo: run ? mayUndo(run.status, nextFirst) : false,
        arms,
        totals: {
          pupils: sum("pupils"),
          promote: arms.filter((a) => !a.graduates).reduce((n, a) => n + a.promote, 0),
          repeat: sum("repeat"),
          decide: sum("decide"),
          graduate: arms.filter((a) => a.graduates).reduce((n, a) => n + a.promote, 0),
          arms: arms.length,
        },
        missingSteps: [...new Set(arms.filter((a) => !a.movesTo).map((a) => ctx.arms.find((x) => x.id === a.id)!.className))],
      };
    },
    db,
  );
}

export type ReviewPupil = {
  pupilId: string;
  name: string;
  admissionNumber: string;
  average: number | null;
  termsNote: string;
  belowRequired: string[];
  suggested: string;
  outcome: string;
  decided: boolean;
  reason: string;
  toArmId: string | null;
  toArmName: string;
  choices: { promote: { id: string; name: string }[]; repeat: { id: string; name: string }[] };
};

export type ClassReview = {
  arm: { id: string; name: string };
  movesTo: string | null;
  graduates: boolean;
  status: PromotionRunStatus;
  reviewed: boolean;
  pupils: ReviewPupil[];
};

export async function getClassReview(actor: Actor, armId: string, db: Db = getDb()): Promise<ClassReview | null> {
  assertCan(actor, "promotion.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const found = await promotionSessions(tx);
      const run = found ? await runOf(tx, found.session.id) : null;
      const ctx = await armsAndSteps(tx);
      const arm = ctx.arms.find((a) => a.id === armId);
      if (!run || !arm) return null;
      const rows = await tx
        .select({ row: promotionPupils, firstName: pupils.firstName, lastName: pupils.lastName, admissionNumber: pupils.admissionNumber })
        .from(promotionPupils)
        .innerJoin(pupils, eq(pupils.id, promotionPupils.pupilId))
        .where(and(eq(promotionPupils.runId, run.id), eq(promotionPupils.fromArmId, armId)))
        .orderBy(asc(pupils.firstName), asc(pupils.lastName));
      const [review] = await tx.select().from(promotionArmReviews).where(and(eq(promotionArmReviews.runId, run.id), eq(promotionArmReviews.armId, armId)));
      const names = new Map(ctx.arms.map((a) => [a.id, a.name]));
      const graduates = ctx.steps.get(arm.classId)?.graduates ?? false;
      const pick = (o: string) => armChoices(o, arm, ctx).map((a) => ({ id: a.id, name: a.name }));
      return {
        arm: { id: arm.id, name: arm.name },
        movesTo: ctx.movesTo(arm.classId),
        graduates,
        status: run.status,
        reviewed: Boolean(review),
        pupils: rows.map(({ row, firstName, lastName, admissionNumber }) => {
          const outcome = finalOutcome(row);
          return {
            pupilId: row.pupilId,
            name: `${firstName} ${lastName}`,
            admissionNumber,
            average: row.average,
            termsNote: termsNote(row.termsUsed),
            belowRequired: row.belowRequired,
            suggested: row.suggested,
            outcome,
            decided: row.decision !== null,
            reason: row.reason,
            toArmId: row.toArmId,
            toArmName: graduates && outcome === "promote" ? OUTCOME_LABEL.graduate : row.toArmId ? (names.get(row.toArmId) ?? "") : "",
            choices: { promote: pick("promote"), repeat: pick("repeat") },
          };
        }),
      };
    },
    db,
  );
}

async function draftRow(tx: TenantTx, pupilId: string) {
  const { session } = await sessionsOrThrow(tx);
  const run = await runOf(tx, session.id);
  assertDraft(run);
  const [row] = await tx.select().from(promotionPupils).where(and(eq(promotionPupils.runId, run.id), eq(promotionPupils.pupilId, pupilId)));
  if (!row) throw new InputError("That pupil is not in the proposal. Update the proposal first.");
  const [pupil] = await tx.select({ firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, pupilId));
  return { run, row, name: `${pupil.firstName} ${pupil.lastName}` };
}

// The Director's decision. Choosing the suggestion again with no reason clears the decision.
export async function setOutcome(
  actor: Actor,
  input: { pupilId: string; outcome: string; reason: string },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "promotion.decide");
  if (input.outcome !== "promote" && input.outcome !== "repeat") throw new InputError("Choose promote or repeat.");
  const outcome: PromotionOutcome = input.outcome;
  const reason = input.reason.trim();
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { run, row, name } = await draftRow(tx, input.pupilId);
      const followsSuggestion = outcome === row.suggested && !reason;
      if (!followsSuggestion && !reason) throw new InputError("Add a reason. Reasons are kept in the audit log.");
      const ctx = await armsAndSteps(tx);
      const fromArm = ctx.arms.find((a) => a.id === row.fromArmId);
      if (!fromArm) throw new InputError("That pupil's class no longer exists. Update the proposal.");
      // A new outcome means a new class, so the arm goes back to its default.
      const before = finalOutcome(row);
      const choices = armChoices(outcome, fromArm, ctx);
      const toArmId =
        before === outcome && row.toArmId ? row.toArmId : defaultArm(fromArm.armName, choices.map((a) => ({ id: a.id, name: a.armName })));
      await tx
        .update(promotionPupils)
        .set({ decision: followsSuggestion ? null : outcome, reason: followsSuggestion ? "" : reason, toArmId })
        .where(and(eq(promotionPupils.runId, run.id), eq(promotionPupils.pupilId, input.pupilId)));
      await auditAs(tx, actor, {
        action: "promotion.outcome_changed",
        summary: `Changed ${name}'s promotion outcome to ${OUTCOME_LABEL[outcome].toLowerCase()}`,
        recordType: "pupil",
        recordId: input.pupilId,
        recordLabel: name,
        oldValue: { outcome: before, reason: row.reason },
        newValue: { outcome, reason: followsSuggestion ? "" : reason },
      });
    },
    db,
  );
}

// Arm reshuffling by management (plan S14).
export async function setNextArm(actor: Actor, input: { pupilId: string; armId: string }, db: Db = getDb()): Promise<void> {
  assertCan(actor, "promotion.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { run, row, name } = await draftRow(tx, input.pupilId);
      const ctx = await armsAndSteps(tx);
      const fromArm = ctx.arms.find((a) => a.id === row.fromArmId);
      const choices = fromArm ? armChoices(finalOutcome(row), fromArm, ctx) : [];
      const target = choices.find((a) => a.id === input.armId);
      if (!target) throw new InputError("Choose one of the arms listed.");
      await tx.update(promotionPupils).set({ toArmId: target.id }).where(and(eq(promotionPupils.runId, run.id), eq(promotionPupils.pupilId, input.pupilId)));
      const names = new Map(ctx.arms.map((a) => [a.id, a.name]));
      await auditAs(tx, actor, {
        action: "promotion.arm_changed",
        summary: `Moved ${name} to ${target.name} for next session`,
        recordType: "pupil",
        recordId: input.pupilId,
        recordLabel: name,
        oldValue: { arm: row.toArmId ? (names.get(row.toArmId) ?? null) : null },
        newValue: { arm: target.name },
      });
    },
    db,
  );
}

// "Confirm this class" (Figma A10.d2): the class shows as Reviewed. Refused while a pupil still
// needs a decision.
export async function confirmClass(actor: Actor, armId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "promotion.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { session } = await sessionsOrThrow(tx);
      const run = await runOf(tx, session.id);
      assertDraft(run);
      const rows = await tx.select().from(promotionPupils).where(and(eq(promotionPupils.runId, run.id), eq(promotionPupils.fromArmId, armId)));
      if (rows.length === 0) throw new InputError("That class has no pupils in the proposal.");
      const open = rows.filter((r) => finalOutcome(r) === "decide").length;
      if (open) throw new InputError(`${open} pupil${open === 1 ? " needs" : "s need"} a decision from the Director first.`);
      await tx.insert(promotionArmReviews).values({ schoolId: actor.schoolId, runId: run.id, armId, confirmedBy: actor.userId }).onConflictDoNothing();
      const ctx = await armsAndSteps(tx);
      const arm = ctx.arms.find((a) => a.id === armId);
      await auditAs(tx, actor, {
        action: "promotion.class_confirmed",
        summary: `Confirmed promotion for ${arm?.name ?? "a class"}`,
        recordType: "class_arm",
        recordId: armId,
        recordLabel: arm?.name,
      });
    },
    db,
  );
}
