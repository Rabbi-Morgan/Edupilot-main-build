// The report generation list (Figma A07.13): every class arm with results in a term, its card
// layout and whether its cards are ready to print (results approved) or a preview only.
import { eq, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { subjectResults } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";
import { allArms, type Arm } from "@/features/results/access";
import { isRubricLevel } from "@/features/results/schemes";
import { approvedArms } from "@/features/results/state";
import { reportTerm, visibleArms, type ReportTerm } from "./access";
import { layoutOf, type CardLayout } from "./layouts";

export type ReportClassRow = { arm: Arm; pupils: number; schemeType: string; layout: CardLayout; approved: boolean };

export async function listReportClasses(
  actor: Actor,
  termId: string | undefined,
  db: Db = getDb(),
): Promise<{ term: ReportTerm; terms: ReportTerm[]; rows: ReportClassRow[] }> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const allowed = await visibleArms(tx, actor);
      const { term, terms } = await reportTerm(tx, termId);
      const counts = await tx
        .select({ armId: subjectResults.classArmId, pupils: sql<number>`count(distinct ${subjectResults.pupilId})::int` })
        .from(subjectResults)
        .where(eq(subjectResults.termId, term.id))
        .groupBy(subjectResults.classArmId);
      const countOf = new Map(counts.map((c) => [c.armId, c.pupils]));
      const approved = await approvedArms(tx, term.id);
      const arms = (await allArms(tx)).filter((a) => countOf.has(a.id) && (!allowed || allowed.has(a.id)));
      const layouts = new Map<string, CardLayout>();
      for (const level of new Set(arms.map((a) => a.level))) layouts.set(level, await layoutOf(tx, level));
      const rows = arms.map((arm) => ({
        arm,
        pupils: countOf.get(arm.id) ?? 0,
        schemeType: isRubricLevel(arm.level) ? "Descriptive" : "Scores and grades",
        layout: layouts.get(arm.level)!,
        approved: approved.has(arm.id),
      }));
      return { term, terms, rows };
    },
    db,
  );
}
