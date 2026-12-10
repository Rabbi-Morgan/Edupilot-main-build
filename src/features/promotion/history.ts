// Promotion history (A10 sidebar "History"; no Figma frame, DESIGN-GAPS): every applied or
// locked promotion, per class, with the pupils who repeated or graduated by name. Pupils are
// never ranked, so averages are not listed here.
import { asc, desc, eq, inArray, isNotNull, and } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { academicSessions, promotionPupils, promotionRuns, pupils, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { armsAndSteps } from "./shared";

export type HistoryRun = {
  id: string;
  from: string;
  to: string;
  status: "applied" | "locked";
  appliedAt: Date;
  appliedBy: string;
  classes: { name: string; pupils: number; promoted: number; repeated: number; graduated: number; movedTo: string }[];
  repeated: { name: string; className: string; reason: string }[];
  graduated: number;
};

export async function promotionHistory(actor: Actor, db: Db = getDb()): Promise<HistoryRun[]> {
  assertCan(actor, "promotion.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const runs = await tx
        .select({ run: promotionRuns, by: users.fullName })
        .from(promotionRuns)
        .leftJoin(users, eq(users.id, promotionRuns.appliedBy))
        .where(isNotNull(promotionRuns.appliedAt))
        .orderBy(desc(promotionRuns.appliedAt));
      if (runs.length === 0) return [];
      const sessionIds = runs.flatMap((r) => [r.run.sessionId, r.run.nextSessionId].filter((id): id is string => Boolean(id)));
      const sessionNames = new Map(
        (await tx.select({ id: academicSessions.id, name: academicSessions.name }).from(academicSessions).where(inArray(academicSessions.id, sessionIds))).map((s) => [s.id, s.name]),
      );
      const ctx = await armsAndSteps(tx);
      const armName = new Map(ctx.arms.map((a) => [a.id, a.name]));
      const rows = await tx
        .select({ row: promotionPupils, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(promotionPupils)
        .innerJoin(pupils, eq(pupils.id, promotionPupils.pupilId))
        .where(and(inArray(promotionPupils.runId, runs.map((r) => r.run.id)), isNotNull(promotionPupils.appliedOutcome)))
        .orderBy(asc(pupils.firstName), asc(pupils.lastName));

      return runs.map(({ run, by }) => {
        const own = rows.filter((r) => r.row.runId === run.id);
        const armIds = [...new Set(own.map((r) => r.row.fromArmId ?? ""))];
        const classes = armIds
          .map((armId) => {
            const inArm = own.filter((r) => (r.row.fromArmId ?? "") === armId);
            const count = (o: string) => inArm.filter((r) => r.row.appliedOutcome === o).length;
            const movedTo = [...new Set(inArm.filter((r) => r.row.appliedOutcome === "promote").map((r) => armName.get(r.row.toArmId ?? "") ?? ""))].filter(Boolean);
            return {
              name: armName.get(armId) ?? "Class removed",
              pupils: inArm.length,
              promoted: count("promote"),
              repeated: count("repeat"),
              graduated: count("graduate"),
              movedTo: count("graduate") === inArm.length ? "Graduated" : movedTo.join(", "),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        return {
          id: run.id,
          from: sessionNames.get(run.sessionId) ?? "",
          to: sessionNames.get(run.nextSessionId ?? "") ?? "",
          status: run.status === "locked" ? "locked" : "applied",
          appliedAt: run.appliedAt!,
          appliedBy: by ?? "",
          classes,
          repeated: own
            .filter((r) => r.row.appliedOutcome === "repeat")
            .map((r) => ({ name: `${r.firstName} ${r.lastName}`, className: armName.get(r.row.fromArmId ?? "") ?? "", reason: r.row.reason })),
          graduated: own.filter((r) => r.row.appliedOutcome === "graduate").length,
        };
      });
    },
    db,
  );
}
