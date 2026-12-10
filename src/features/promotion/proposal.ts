// Making (or updating) the promotion proposal (plan S14: "automatic promotion proposal from the
// average of completed terms"). The numbers come from rules.ts; this file only reads results.
// A term counts for a pupil only when that pupil's class arm was approved for it (owner's
// answer: approved terms only). Updating keeps every decision, reason and chosen arm, but
// clears the classes' "Reviewed" marks, because the suggestions may have changed.
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classApprovals, promotionArmReviews, promotionPupils, promotionRuns, pupils, subjectResults, subjects } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { totalOf } from "@/features/results/calc";
import { isRubricLevel, termScheme } from "@/features/results/schemes";
import type { Level } from "@/features/setup/levels";
import { defaultArm, yearlyResult, type TermScores } from "./rules";
import { armChoices, armsAndSteps, assertDraft, runOf, sessionsOrThrow, type ArmInfo } from "./shared";
import { ruleFor } from "./settings";

type Computed = { pupilId: string; arm: ArmInfo } & ReturnType<typeof yearlyResult>;

async function computeAll(tx: TenantTx, termIds: string[], arms: ArmInfo[]): Promise<Computed[]> {
  const armById = new Map(arms.map((a) => [a.id, a]));
  const pupilRows = (await tx.select({ id: pupils.id, armId: pupils.classArmId }).from(pupils).where(eq(pupils.status, "active"))).filter(
    (p) => p.armId && armById.has(p.armId),
  );
  if (pupilRows.length === 0) return [];

  const approved = new Set(
    (await tx.select().from(classApprovals).where(inArray(classApprovals.termId, termIds))).map((a) => `${a.termId}:${a.classArmId}`),
  );
  const results = await tx.select().from(subjectResults).where(inArray(subjectResults.termId, termIds));
  const gradeOnly = new Map((await tx.select({ id: subjects.id, gradeOnly: subjects.gradeOnly }).from(subjects)).map((s) => [s.id, s.gradeOnly]));

  // A pupil's results by term.
  const byPupil = new Map<string, Map<string, typeof results>>();
  for (const r of results) {
    const terms = byPupil.get(r.pupilId) ?? new Map();
    terms.set(r.termId, [...(terms.get(r.termId) ?? []), r]);
    byPupil.set(r.pupilId, terms);
  }

  // The scheme each term used for each level, read once.
  const schemes = new Map<string, Awaited<ReturnType<typeof termScheme>>>();
  const schemeOf = async (termId: string, level: Level) => {
    const key = `${termId}:${level}`;
    if (!schemes.has(key)) schemes.set(key, await termScheme(tx, termId, level));
    return schemes.get(key)!;
  };
  const rules = new Map<Level, Awaited<ReturnType<typeof ruleFor>>>();
  const subjectNames = new Map((await tx.select({ id: subjects.id, name: subjects.name }).from(subjects)).map((s) => [s.id, s.name]));

  const out: Computed[] = [];
  for (const p of pupilRows) {
    const arm = armById.get(p.armId!)!;
    // The rule is the level of the class the pupil is in now.
    if (!rules.has(arm.level)) rules.set(arm.level, await ruleFor(tx, arm.level));
    const rule = rules.get(arm.level)!;
    const termScores: TermScores[] = [];
    for (const termId of termIds) {
      const rows = byPupil.get(p.id)?.get(termId) ?? [];
      // The arm the results were entered in (S7 keeps it), so a mid-year class move still counts.
      if (!rows.some((r) => r.classArmId && approved.has(`${termId}:${r.classArmId}`))) continue;
      const level = armById.get(rows.find((r) => r.classArmId)!.classArmId!)?.level ?? arm.level;
      const scheme = await schemeOf(termId, level);
      termScores.push({
        subjects: rows.map((r) => ({ subjectId: r.subjectId, total: totalOf(r.marks, scheme.components), gradeOnly: gradeOnly.get(r.subjectId) ?? false })),
      });
    }
    const result = yearlyResult({
      terms: termScores,
      passMark: rule.passMark,
      required: rule.requiredSubjectIds.map((id) => ({ id, name: subjectNames.get(id) ?? "" })).filter((s) => s.name),
      scored: !isRubricLevel(arm.level),
    });
    out.push({ pupilId: p.id, arm, ...result });
  }
  return out;
}

export async function makeProposal(actor: Actor, db: Db = getDb()): Promise<{ pupils: number }> {
  assertCan(actor, "promotion.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { session, next } = await sessionsOrThrow(tx);
      let run = await runOf(tx, session.id);
      if (run) assertDraft(run);
      else {
        [run] = await tx
          .insert(promotionRuns)
          .values({ schoolId: actor.schoolId, sessionId: session.id, nextSessionId: next?.id ?? null, proposedBy: actor.userId })
          .returning();
      }
      const ctx = await armsAndSteps(tx);
      const computed = await computeAll(tx, session.terms.map((t) => t.id), ctx.arms);
      const existing = new Map((await tx.select().from(promotionPupils).where(eq(promotionPupils.runId, run.id))).map((r) => [r.pupilId, r]));

      const upserts: (typeof promotionPupils.$inferInsert)[] = [];
      for (const c of computed) {
        const before = existing.get(c.pupilId);
        // Keep the reviewer's work while the pupil is still in the same arm.
        const keep = before && before.fromArmId === c.arm.id;
        const outcome = keep && before.decision ? before.decision : c.suggested;
        const choices = armChoices(outcome, c.arm, ctx);
        const keptArm = keep && before.toArmId && choices.some((a) => a.id === before.toArmId) ? before.toArmId : null;
        const values = {
          fromArmId: c.arm.id,
          average: c.average,
          termsUsed: c.termsUsed,
          belowRequired: c.belowRequired,
          suggested: c.suggested,
          decision: keep ? before.decision : null,
          reason: keep ? before.reason : "",
          toArmId: keptArm ?? defaultArm(c.arm.armName, choices.map((a) => ({ id: a.id, name: a.armName }))),
        };
        upserts.push({ schoolId: actor.schoolId, runId: run.id, pupilId: c.pupilId, ...values });
      }
      // One statement per 500 pupils, not one per pupil.
      for (let i = 0; i < upserts.length; i += 500) {
        await tx
          .insert(promotionPupils)
          .values(upserts.slice(i, i + 500))
          .onConflictDoUpdate({
            target: [promotionPupils.runId, promotionPupils.pupilId],
            set: {
              fromArmId: sql`excluded.from_arm_id`,
              average: sql`excluded.average`,
              termsUsed: sql`excluded.terms_used`,
              belowRequired: sql`excluded.below_required`,
              suggested: sql`excluded.suggested`,
              decision: sql`excluded.decision`,
              reason: sql`excluded.reason`,
              toArmId: sql`excluded.to_arm_id`,
            },
          });
      }
      // Pupils who left (withdrawn) or lost their class since the last proposal.
      const gone = [...existing.keys()].filter((id) => !computed.some((c) => c.pupilId === id));
      if (gone.length) await tx.delete(promotionPupils).where(and(eq(promotionPupils.runId, run.id), inArray(promotionPupils.pupilId, gone)));
      await tx.delete(promotionArmReviews).where(eq(promotionArmReviews.runId, run.id));
      await tx
        .update(promotionRuns)
        .set({ proposedAt: new Date(), proposedBy: actor.userId, nextSessionId: next?.id ?? null })
        .where(eq(promotionRuns.id, run.id));

      await auditAs(tx, actor, {
        action: "promotion.proposed",
        summary: `${existing.size ? "Updated" : "Made"} the promotion proposal for ${session.name} (${computed.length} pupils)`,
        recordType: "promotion_run",
        recordId: run.id,
        recordLabel: session.name,
        newValue: {
          pupils: computed.length,
          promote: computed.filter((c) => c.suggested === "promote").length,
          repeat: computed.filter((c) => c.suggested === "repeat").length,
          decide: computed.filter((c) => c.suggested === "decide").length,
        },
      });
      return { pupils: computed.length };
    },
    db,
  );
}
