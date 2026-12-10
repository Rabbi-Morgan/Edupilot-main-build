// Lookups every promotion file needs: which session is being promoted, the next session, the
// run, and the class arms with where each class moves to. All inside withSchool.
import { asc, eq } from "drizzle-orm";
import { academicSessions, classArms, classes, promotionRuns, promotionSteps, terms, type PromotionRun } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { armDisplayName } from "@/features/setup/arm-label";
import { isLevel, type Level } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";

export type SessionInfo = {
  id: string;
  name: string;
  terms: { id: string; number: number; status: string; opensOn: string; closesOn: string }[];
};

async function sessionsInOrder(tx: TenantTx): Promise<SessionInfo[]> {
  const sessionRows = await tx.select().from(academicSessions);
  const termRows = await tx.select().from(terms).orderBy(asc(terms.number));
  return sessionRows
    .map((s) => ({
      id: s.id,
      name: s.name,
      terms: termRows
        .filter((t) => t.sessionId === s.id)
        .map((t) => ({ id: t.id, number: t.number, status: t.status, opensOn: t.opensOn, closesOn: t.closesOn })),
    }))
    .filter((s) => s.terms.length > 0)
    .sort((a, b) => a.terms[0].opensOn.localeCompare(b.terms[0].opensOn));
}

// The session being promoted: the one with the open term, otherwise the latest session that
// has started (after the third term closes no term is open). Once the next session's first
// term opens, that session is the current one; the applied run is then in History, and can
// no longer be undone anyway (owner's answer).
export async function promotionSessions(tx: TenantTx): Promise<{ session: SessionInfo; next: SessionInfo | null } | null> {
  const all = await sessionsInOrder(tx);
  const started = all.filter((s) => s.terms.some((t) => t.status !== "upcoming"));
  const session = all.find((s) => s.terms.some((t) => t.status === "open")) ?? started[started.length - 1];
  if (!session) return null;
  return { session, next: all[all.indexOf(session) + 1] ?? null };
}

export async function sessionsOrThrow(tx: TenantTx) {
  const found = await promotionSessions(tx);
  if (!found) throw new InputError("No session has started yet. Promotion follows a session's results.");
  return found;
}

export async function runOf(tx: TenantTx, sessionId: string): Promise<PromotionRun | null> {
  const [run] = await tx.select().from(promotionRuns).where(eq(promotionRuns.sessionId, sessionId));
  return run ?? null;
}

export function assertDraft(run: PromotionRun | null): asserts run is PromotionRun {
  if (!run) throw new InputError("Make the promotion proposal first.");
  if (run.status !== "draft") throw new InputError("Promotion has been applied. Undo it first to change anything.");
}

export type ArmInfo = {
  id: string;
  name: string;
  armName: string;
  classId: string;
  className: string;
  level: Level;
};

export type StepInfo = { nextClassId: string | null; graduates: boolean };

export async function armsAndSteps(tx: TenantTx) {
  const rows = await tx
    .select({ id: classArms.id, armName: classArms.name, classId: classes.id, className: classes.name, level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .orderBy(asc(classes.name), asc(classArms.name));
  const arms: ArmInfo[] = rows
    .filter((r) => isLevel(r.level))
    .map((r) => ({ ...r, level: r.level as Level, name: armDisplayName(r.className, r.armName) }));
  const steps = new Map<string, StepInfo>(
    (await tx.select().from(promotionSteps)).map((s) => [s.classId, { nextClassId: s.nextClassId, graduates: s.graduates }]),
  );
  const classNames = new Map(rows.map((r) => [r.classId, r.className]));
  // "Primary 5" / "Graduate" / null (not set yet).
  const movesTo = (classId: string): string | null => {
    const step = steps.get(classId);
    if (!step) return null;
    if (step.graduates) return "Graduate";
    return step.nextClassId ? (classNames.get(step.nextClassId) ?? null) : null;
  };
  const armsOfClass = (classId: string) => arms.filter((a) => a.classId === classId);
  return { arms, steps, movesTo, armsOfClass };
}

// The arms a pupil may go to: the next class's arms when promoted, the same class's when repeating.
export function armChoices(
  outcome: string,
  fromArm: ArmInfo,
  ctx: Awaited<ReturnType<typeof armsAndSteps>>,
): ArmInfo[] {
  if (outcome === "repeat") return ctx.armsOfClass(fromArm.classId);
  if (outcome !== "promote") return [];
  const step = ctx.steps.get(fromArm.classId);
  if (!step || step.graduates || !step.nextClassId) return [];
  return ctx.armsOfClass(step.nextClassId);
}

