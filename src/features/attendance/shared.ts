// Small pieces every attendance service uses: open-day check, pupils with their class, and the
// one way a mark row is written.
import { and, eq, inArray, sql } from "drizzle-orm";
import { attendanceMarks, classArms, classes, pupils } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { openDaysIn } from "@/features/calendar/open-days";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { armDisplayName } from "@/features/setup/arm-label";

export async function assertOpenDay(tx: TenantTx, day: string, who = "That day"): Promise<void> {
  const open = await openDaysIn(tx, day, day);
  if (open.length === 0) throw new InputError(`${who} (${formatDay(day)}) is not a school day, so there is no attendance to record.`);
}

export type PupilRow = { id: string; name: string; admissionNumber: string; classArmId: string | null; className: string };

// Active pupils with their class arm label ("Primary 4A"). `where` narrows the list.
export async function activePupils(tx: TenantTx, where?: ReturnType<typeof and>): Promise<PupilRow[]> {
  const rows = await tx
    .select({
      id: pupils.id,
      firstName: pupils.firstName,
      lastName: pupils.lastName,
      admissionNumber: pupils.admissionNumber,
      classArmId: pupils.classArmId,
      armName: classArms.name,
      className: classes.name,
    })
    .from(pupils)
    .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
    .leftJoin(classes, eq(classes.id, classArms.classId))
    .where(and(eq(pupils.status, "active"), where))
    .orderBy(pupils.firstName, pupils.lastName);
  return rows.map((r) => ({
    id: r.id,
    name: `${r.firstName} ${r.lastName}`,
    admissionNumber: r.admissionNumber,
    classArmId: r.classArmId,
    className: r.className && r.armName ? armDisplayName(r.className, r.armName) : "No class",
  }));
}

export async function marksFor(tx: TenantTx, day: string, pupilIds: string[]) {
  if (pupilIds.length === 0) return new Map<string, typeof attendanceMarks.$inferSelect>();
  const rows = await tx
    .select()
    .from(attendanceMarks)
    .where(and(eq(attendanceMarks.day, day), inArray(attendanceMarks.pupilId, pupilIds)));
  return new Map(rows.map((r) => [r.pupilId, r]));
}

type MarkChange = {
  schoolId: string;
  pupil: PupilRow;
  day: string;
  markedBy: string;
  morning?: boolean;
  afternoon?: boolean;
  arrivedAt?: Date | null;
  leftAt?: Date | null;
};

// Insert or update one pupil's day. Only the fields given change; arrivedAt keeps the first
// scan of the day (coalesce), so a second scan-in does not make an on-time pupil late.
export async function writeMark(tx: TenantTx, change: MarkChange): Promise<void> {
  const set: Record<string, unknown> = { classArmId: change.pupil.classArmId, markedBy: change.markedBy, updatedAt: new Date() };
  if (change.morning !== undefined) set.morning = change.morning;
  if (change.afternoon !== undefined) set.afternoon = change.afternoon;
  if (change.arrivedAt) set.arrivedAt = sql`coalesce(${attendanceMarks.arrivedAt}, ${change.arrivedAt.toISOString()}::timestamptz)`;
  if (change.leftAt !== undefined) set.leftAt = change.leftAt;
  await tx
    .insert(attendanceMarks)
    .values({
      schoolId: change.schoolId,
      pupilId: change.pupil.id,
      day: change.day,
      classArmId: change.pupil.classArmId,
      morning: change.morning ?? false,
      afternoon: change.afternoon ?? false,
      arrivedAt: change.arrivedAt ?? null,
      leftAt: change.leftAt ?? null,
      markedBy: change.markedBy,
    })
    .onConflictDoUpdate({ target: [attendanceMarks.pupilId, attendanceMarks.day], set });
}
