// Promotion rules (A10 sidebar "Rules"; no Figma frame, DESIGN-GAPS): per level the pass mark
// and required subjects (owner's answer: per level), and per class where it moves to. School
// settings, so they need school.manage (Administrator, Director; role matrix A10). A change
// applies to the next proposal: a stored proposal keeps its numbers until it is updated.
import { asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classes, promotionRules, promotionSteps, subjects } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isRubricLevel, liveScheme } from "@/features/results/schemes";
import { isLevel, LEVELS, levelLabel, type Level } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";

export type LevelRule = { level: Level; passMark: number; requiredSubjectIds: string[]; stored: boolean };

// The rule a level uses: its saved row, or the report scheme's pass mark and no required subjects.
export async function ruleFor(tx: TenantTx, level: Level): Promise<LevelRule> {
  const [row] = await tx.select().from(promotionRules).where(eq(promotionRules.level, level));
  if (row) return { level, passMark: row.passMark, requiredSubjectIds: row.requiredSubjectIds, stored: true };
  return { level, passMark: (await liveScheme(tx, level)).passMark, requiredSubjectIds: [], stored: false };
}

export type RulesPage = {
  levels: (LevelRule & { label: string; scored: boolean; subjects: { id: string; name: string }[] })[];
  classes: { id: string; name: string; level: Level; nextClassId: string | null; graduates: boolean }[];
};

export async function getPromotionRules(actor: Actor, db: Db = getDb()): Promise<RulesPage> {
  assertCan(actor, "promotion.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const classRows = await tx.select().from(classes).orderBy(asc(classes.name));
      const steps = new Map((await tx.select().from(promotionSteps)).map((s) => [s.classId, s]));
      const subjectRows = await tx.select({ id: subjects.id, name: subjects.name, level: subjects.level }).from(subjects).orderBy(asc(subjects.name));
      // Only levels the school has classes in.
      const used = LEVELS.filter((l) => classRows.some((c) => c.level === l.key));
      const levels = [];
      for (const l of used) {
        levels.push({
          ...(await ruleFor(tx, l.key)),
          label: l.label,
          scored: !isRubricLevel(l.key),
          subjects: subjectRows.filter((s) => s.level === l.key).map((s) => ({ id: s.id, name: s.name })),
        });
      }
      return {
        levels,
        classes: classRows
          .filter((c) => isLevel(c.level))
          .map((c) => ({
            id: c.id,
            name: c.name,
            level: c.level as Level,
            nextClassId: steps.get(c.id)?.nextClassId ?? null,
            graduates: steps.get(c.id)?.graduates ?? false,
          })),
      };
    },
    db,
  );
}

export async function saveLevelRule(
  actor: Actor,
  input: { level: string; passMark: string; requiredSubjectIds: string[] },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "school.manage");
  if (!isLevel(input.level)) throw new InputError("Choose a level.");
  const level = input.level;
  const passMark = Number(input.passMark);
  if (!Number.isInteger(passMark) || passMark < 1 || passMark > 100) throw new InputError("The pass mark is a whole number from 1 to 100.");
  const wanted = [...new Set(input.requiredSubjectIds)];
  await withSchool(
    actor.schoolId,
    async (tx) => {
      if (wanted.length) {
        const found = await tx.select({ id: subjects.id, level: subjects.level }).from(subjects).where(inArray(subjects.id, wanted));
        if (found.length !== wanted.length || found.some((s) => s.level !== level)) throw new InputError("Pick subjects of this level only.");
      }
      const before = await ruleFor(tx, level);
      await tx
        .insert(promotionRules)
        .values({ schoolId: actor.schoolId, level, passMark, requiredSubjectIds: wanted, updatedBy: actor.userId })
        .onConflictDoUpdate({
          target: [promotionRules.schoolId, promotionRules.level],
          set: { passMark, requiredSubjectIds: wanted, updatedBy: actor.userId, updatedAt: new Date() },
        });
      await auditAs(tx, actor, {
        action: "promotion.rule_changed",
        summary: `Changed the promotion rule for ${levelLabel(level)}`,
        recordType: "promotion_rule",
        recordLabel: levelLabel(level),
        oldValue: { passMark: before.passMark, requiredSubjectIds: before.requiredSubjectIds },
        newValue: { passMark, requiredSubjectIds: wanted },
      });
    },
    db,
  );
}

// next = a class id, "graduate", or "" (not set).
export async function saveStep(actor: Actor, classId: string, next: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select().from(classes).where(eq(classes.id, classId));
      if (!row) throw new InputError("That class no longer exists.");
      const graduates = next === "graduate";
      let nextClassId: string | null = null;
      if (next && !graduates) {
        if (next === classId) throw new InputError("A class cannot move to itself.");
        const [target] = await tx.select().from(classes).where(eq(classes.id, next));
        if (!target) throw new InputError("Choose a class from the list.");
        nextClassId = target.id;
      }
      const [before] = await tx.select().from(promotionSteps).where(eq(promotionSteps.classId, classId));
      if (!next) await tx.delete(promotionSteps).where(eq(promotionSteps.classId, classId));
      else
        await tx
          .insert(promotionSteps)
          .values({ schoolId: actor.schoolId, classId, nextClassId, graduates })
          .onConflictDoUpdate({ target: promotionSteps.classId, set: { nextClassId, graduates } });
      await auditAs(tx, actor, {
        action: "promotion.step_changed",
        summary: `Changed where ${row.name} moves to`,
        recordType: "class",
        recordId: classId,
        recordLabel: row.name,
        oldValue: before ? { nextClassId: before.nextClassId, graduates: before.graduates } : null,
        newValue: next ? { nextClassId, graduates } : null,
      });
    },
    db,
  );
}
