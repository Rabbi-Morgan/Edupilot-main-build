// Attendance settings (School setup → Attendance): the school's time zone, the time after which
// a gate scan-in is Late, and the time the school day ends. Stored on school_profiles.
// Reading: anyone signed in at the school. Changing: "Manage school setup".
import { getDb, type Db } from "@/db/client";
import { schoolProfiles } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { isTime, isTimeZone, schoolClock, type SchoolClock } from "./clock";

export type AttendanceSettings = { timeZone: string; lateAfter: string; dayEndsAt: string };

export const DEFAULT_SETTINGS: AttendanceSettings = { timeZone: "Africa/Lagos", lateAfter: "08:00", dayEndsAt: "14:00" };

export async function readSettings(tx: TenantTx): Promise<AttendanceSettings> {
  const [row] = await tx
    .select({ timeZone: schoolProfiles.timeZone, lateAfter: schoolProfiles.lateAfter, dayEndsAt: schoolProfiles.dayEndsAt })
    .from(schoolProfiles);
  return row ?? DEFAULT_SETTINGS;
}

export async function getAttendanceSettings(schoolId: string, db: Db = getDb()): Promise<AttendanceSettings> {
  return withSchool(schoolId, readSettings, db);
}

// Has the school day ended? After that, scan-outs keep the afternoon and unconfirmed registers
// count as confirmed automatically.
export function dayHasEnded(day: string, clock: SchoolClock, settings: AttendanceSettings): boolean {
  return day < clock.day || (day === clock.day && clock.time >= settings.dayEndsAt);
}

export function isLate(arrivedTime: string, settings: AttendanceSettings): boolean {
  return arrivedTime !== "" && arrivedTime > settings.lateAfter;
}

export async function schoolNow(tx: TenantTx, now: Date) {
  const settings = await readSettings(tx);
  return { settings, clock: schoolClock(now, settings.timeZone) };
}

export async function setAttendanceSettings(actor: Actor, input: AttendanceSettings, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const next = { timeZone: input.timeZone.trim(), lateAfter: input.lateAfter.trim(), dayEndsAt: input.dayEndsAt.trim() };
  if (!isTimeZone(next.timeZone)) throw new InputError("Choose the school's time zone from the list.");
  if (!isTime(next.lateAfter)) throw new InputError("Enter the late time like 08:00.");
  if (!isTime(next.dayEndsAt)) throw new InputError("Enter the end of the school day like 14:00.");
  if (next.dayEndsAt <= next.lateAfter) throw new InputError("The school day must end after the late time.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await readSettings(tx);
      if (before.timeZone === next.timeZone && before.lateAfter === next.lateAfter && before.dayEndsAt === next.dayEndsAt) return;
      await tx.update(schoolProfiles).set({ ...next, updatedAt: new Date() });
      await auditAs(tx, actor, {
        action: "attendance.settings_changed",
        summary: "Changed the attendance settings",
        recordType: "attendance_settings",
        oldValue: before,
        newValue: next,
      });
    },
    db,
  );
}
