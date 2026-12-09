// Attendance corrections (Figma A06.10, A06.11): Administration, Management and Administrator
// change a recorded mark on any past or current school day. A reason is required, and every
// correction is kept twice: in attendance_corrections (the list) and the audit log.
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceCorrections, pupils, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { halvesOf, isMarkState, markLabel, markState, type MarkState } from "./marks";
import { activePupils, assertOpenDay, marksFor, writeMark } from "./shared";
import { schoolNow } from "./settings";

export async function listCorrections(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "attendance.correct");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({
          id: attendanceCorrections.id,
          pupilId: attendanceCorrections.pupilId,
          day: attendanceCorrections.day,
          was: attendanceCorrections.was,
          now: attendanceCorrections.now,
          reason: attendanceCorrections.reason,
          changedBy: users.fullName,
        })
        .from(attendanceCorrections)
        .leftJoin(users, eq(users.id, attendanceCorrections.changedBy))
        .orderBy(desc(attendanceCorrections.createdAt))
        .limit(100);
      const kids = new Map((await activePupils(tx)).map((p) => [p.id, p]));
      return rows.map((r) => ({
        ...r,
        was: r.was as MarkState,
        now: r.now as MarkState,
        pupil: kids.get(r.pupilId)?.name ?? "Pupil no longer at school",
        className: kids.get(r.pupilId)?.className ?? "",
        changedBy: r.changedBy ?? "Removed user",
      }));
    },
    db,
  );
}

// "Search by name or School ID" on the New correction page.
export async function findPupilsForCorrection(actor: Actor, query: string, db: Db = getDb()) {
  assertCan(actor, "attendance.correct");
  const words = query.trim();
  if (words.length < 2) return [];
  const like = `%${words.replace(/[%_]/g, "")}%`;
  return withSchool(
    actor.schoolId,
    async (tx) =>
      (
        await activePupils(
          tx,
          and(
            or(
              ilike(pupils.admissionNumber, like),
              ilike(sql`${pupils.firstName} || ' ' || ${pupils.lastName}`, like),
            ),
          ),
        )
      ).slice(0, 20),
    db,
  );
}

function cleanDay(input: string, today: string): string {
  const day = parseDate(input);
  if (!day) throw new InputError("Enter the date to correct.");
  if (day > today) throw new InputError("You cannot correct a day that has not happened yet.");
  return day;
}

// The pupil and their current mark for the form's "Was …" line.
export async function correctionTarget(actor: Actor, pupilId: string, dayInput: string, now = new Date(), db: Db = getDb()) {
  assertCan(actor, "attendance.correct");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { clock } = await schoolNow(tx, now);
      const [pupil] = await activePupils(tx, and(eq(pupils.id, pupilId)));
      if (!pupil) return null;
      const day = parseDate(dayInput) && dayInput <= clock.day ? dayInput : clock.day;
      const mark = (await marksFor(tx, day, [pupil.id])).get(pupil.id);
      return { pupil, day, today: clock.day, current: markState(mark) };
    },
    db,
  );
}

export async function correctAttendance(
  actor: Actor,
  input: { pupilId: string; day: string; state: string; reason: string },
  now = new Date(),
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "attendance.correct");
  const reason = input.reason.trim();
  if (!isMarkState(input.state)) throw new InputError("Choose the new mark.");
  if (!reason) throw new InputError("Enter the reason for the correction. It is shown in the audit log.");
  const next = input.state;
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { clock } = await schoolNow(tx, now);
      const day = cleanDay(input.day, clock.day);
      await assertOpenDay(tx, day);
      const [pupil] = await activePupils(tx, and(eq(pupils.id, input.pupilId)));
      if (!pupil) throw new InputError("Choose a pupil who is at the school.");
      const was = markState((await marksFor(tx, day, [pupil.id])).get(pupil.id));
      if (was === next) throw new InputError(`${pupil.name} is already marked ${markLabel(next)} on ${formatDay(day)}.`);
      await writeMark(tx, { schoolId: actor.schoolId, pupil, day, markedBy: actor.userId, ...halvesOf(next) });
      await tx.insert(attendanceCorrections).values({ schoolId: actor.schoolId, pupilId: pupil.id, day, was, now: next, reason, changedBy: actor.userId });
      await auditAs(tx, actor, {
        action: "attendance.corrected",
        summary: `Corrected ${pupil.name}'s attendance on ${formatDay(day)}: ${markLabel(was)} → ${markLabel(next)}`,
        recordType: "attendance",
        recordId: pupil.id,
        recordLabel: `${pupil.name} · ${day}`,
        oldValue: { mark: was },
        newValue: { mark: next, reason },
      });
    },
    db,
  );
}
