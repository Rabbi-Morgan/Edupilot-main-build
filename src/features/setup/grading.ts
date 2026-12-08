// The school's default grade bands and early-years rubric scale (owner's choice for S2:
// one school-wide set). S7's per-level report schemes start as copies of these.
// Figma A07.6 (grade bands) and A07.20 (rubric levels).
import { asc, desc } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { gradeBands, rubricLevels } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { auditSetup, SetupInputError } from "./shared";

export type BandInput = { grade: string; minScore: number; maxScore: number; remark: string };
export type RubricInput = { label: string; meaning: string };

export async function getGrading(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const bands = await tx
        .select({
          grade: gradeBands.grade,
          minScore: gradeBands.minScore,
          maxScore: gradeBands.maxScore,
          remark: gradeBands.remark,
        })
        .from(gradeBands)
        .orderBy(desc(gradeBands.minScore));
      const rubric = await tx
        .select({ label: rubricLevels.label, meaning: rubricLevels.meaning })
        .from(rubricLevels)
        .orderBy(asc(rubricLevels.position));
      return { bands, rubric };
    },
    db,
  );
}

// Figma: "Bands must cover 0 to 100 with no gaps or overlaps." Whole numbers only; S7
// decides how a total like 69.5 is rounded before it is graded.
export function checkBands(input: BandInput[]): BandInput[] {
  const bands = input
    .map((b) => ({ ...b, grade: b.grade.trim(), remark: b.remark.trim() }))
    .filter((b) => b.grade || b.remark || !Number.isNaN(b.minScore) || !Number.isNaN(b.maxScore));
  if (bands.length < 2) throw new SetupInputError("Add at least two grades.");

  const seen = new Set<string>();
  for (const b of bands) {
    if (!b.grade) throw new SetupInputError("Every band needs a grade, e.g. A.");
    if (seen.has(b.grade.toLowerCase())) throw new SetupInputError(`Grade ${b.grade} is listed twice.`);
    seen.add(b.grade.toLowerCase());
    if (![b.minScore, b.maxScore].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) {
      throw new SetupInputError(`Grade ${b.grade}: scores must be whole numbers from 0 to 100.`);
    }
    if (b.minScore > b.maxScore) throw new SetupInputError(`Grade ${b.grade}: "From" must not be above "To".`);
  }

  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  if (sorted[0].minScore !== 0) throw new SetupInputError("The lowest band must start at 0.");
  if (sorted[sorted.length - 1].maxScore !== 100) throw new SetupInputError("The highest band must end at 100.");
  for (let i = 1; i < sorted.length; i++) {
    const below = sorted[i - 1];
    const band = sorted[i];
    if (band.minScore <= below.maxScore) {
      throw new SetupInputError(`Grades ${below.grade} and ${band.grade} overlap.`);
    }
    if (band.minScore !== below.maxScore + 1) {
      throw new SetupInputError(`There is a gap between ${below.grade} (to ${below.maxScore}) and ${band.grade} (from ${band.minScore}).`);
    }
  }
  return sorted.reverse();
}

export async function saveGradeBands(actor: Actor, input: BandInput[], db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const bands = checkBands(input);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await tx
        .select({ grade: gradeBands.grade, minScore: gradeBands.minScore, maxScore: gradeBands.maxScore, remark: gradeBands.remark })
        .from(gradeBands)
        .orderBy(desc(gradeBands.minScore));
      // The table is small and always saved as a whole, so replace it.
      await tx.delete(gradeBands);
      await tx.insert(gradeBands).values(bands.map((b) => ({ schoolId: actor.schoolId, ...b })));
      await auditSetup(tx, actor, {
        action: "grading.bands_saved",
        summary: "Changed the grade bands",
        recordType: "grading",
        recordLabel: "Grade bands",
        oldValue: before,
        newValue: bands,
      });
    },
    db,
  );
}

export async function saveRubricLevels(actor: Actor, input: RubricInput[], db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const levels = input
    .map((l) => ({ label: l.label.trim(), meaning: l.meaning.trim() }))
    .filter((l) => l.label || l.meaning);
  if (levels.length < 2) throw new SetupInputError("Add at least two rubric levels.");
  const seen = new Set<string>();
  for (const l of levels) {
    if (!l.label) throw new SetupInputError("Every rubric level needs a name, e.g. Secure.");
    if (seen.has(l.label.toLowerCase())) throw new SetupInputError(`${l.label} is listed twice.`);
    seen.add(l.label.toLowerCase());
  }

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await tx
        .select({ label: rubricLevels.label, meaning: rubricLevels.meaning })
        .from(rubricLevels)
        .orderBy(asc(rubricLevels.position));
      await tx.delete(rubricLevels);
      await tx
        .insert(rubricLevels)
        .values(levels.map((l, i) => ({ schoolId: actor.schoolId, position: i + 1, ...l })));
      await auditSetup(tx, actor, {
        action: "grading.rubric_saved",
        summary: "Changed the early-years rubric levels",
        recordType: "grading",
        recordLabel: "Rubric levels",
        oldValue: before,
        newValue: levels,
      });
    },
    db,
  );
}
