// One day of attendance for the whole school: the attendance monitor (Figma A06.5) and the
// absentee list (A06.8). Needs "See attendance and absentees".
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceMarks, classRegisters } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { openDaysIn } from "@/features/calendar/open-days";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { classTeacherNames } from "@/features/staff/assignments";
import { toCsv } from "@/lib/csv";
import { timeAt } from "./clock";
import { dayValue, markLabel, markState, type MarkState } from "./marks";
import { registerStatus, type RegisterStatus } from "./register";
import { activePupils } from "./shared";
import { isLate, schoolNow } from "./settings";

export type PupilDay = {
  id: string;
  name: string;
  admissionNumber: string;
  classArmId: string | null;
  className: string;
  state: MarkState;
  value: number;
  arrived: string;
  left: string;
  late: boolean;
};

export type ClassDay = {
  armId: string;
  className: string;
  teacher: string;
  pupils: number;
  present: number;
  late: number;
  absent: number;
  halfDay: number;
  register: RegisterStatus;
};

// `day` defaults to today at the school. A day that is not a school day comes back with
// openDay false and nobody counted absent.
export async function attendanceDay(actor: Actor, day: string | null, now = new Date(), db: Db = getDb()) {
  assertCan(actor, "attendance.view");
  const teachers = await classTeacherNames(actor.schoolId, db);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { settings, clock } = await schoolNow(tx, now);
      const date = day && day <= clock.day ? day : clock.day;
      const openDay = (await openDaysIn(tx, date, date)).length === 1;
      const kids = await activePupils(tx);
      const markRows = await tx.select().from(attendanceMarks).where(eq(attendanceMarks.day, date));
      const marks = new Map(markRows.map((m) => [m.pupilId, m]));
      const confirmed = new Set(
        (await tx.select({ armId: classRegisters.classArmId }).from(classRegisters).where(eq(classRegisters.day, date))).map((r) => r.armId),
      );
      const pupils: PupilDay[] = kids.map((k) => {
        const mark = marks.get(k.id);
        const arrived = timeAt(mark?.arrivedAt ?? null, settings.timeZone);
        return {
          ...k,
          state: markState(mark),
          value: dayValue(mark),
          arrived,
          left: timeAt(mark?.leftAt ?? null, settings.timeZone),
          late: isLate(arrived, settings),
        };
      });
      const byArm = new Map<string, ClassDay>();
      for (const p of pupils) {
        if (!p.classArmId) continue;
        const row =
          byArm.get(p.classArmId) ??
          {
            armId: p.classArmId,
            className: p.className,
            teacher: teachers.get(p.classArmId) ?? "",
            pupils: 0,
            present: 0,
            late: 0,
            absent: 0,
            halfDay: 0,
            register: registerStatus(confirmed.has(p.classArmId), date, clock, settings),
          };
        row.pupils += 1;
        if (p.value > 0) row.present += 1;
        if (p.value === 0) row.absent += 1;
        if (p.value === 0.5) row.halfDay += 1;
        if (p.late) row.late += 1;
        byArm.set(p.classArmId, row);
      }
      const feedRows = await tx
        .select({ pupilId: attendanceMarks.pupilId, arrivedAt: attendanceMarks.arrivedAt })
        .from(attendanceMarks)
        .where(and(eq(attendanceMarks.day, date), isNotNull(attendanceMarks.arrivedAt)))
        .orderBy(desc(attendanceMarks.arrivedAt))
        .limit(6);
      const byId = new Map(pupils.map((p) => [p.id, p]));
      const classesList = [...byArm.values()].sort((a, b) => a.className.localeCompare(b.className, "en", { numeric: true }));
      return {
        day: date,
        today: clock.day,
        isToday: date === clock.day,
        openDay,
        lateAfter: settings.lateAfter,
        totals: {
          expected: pupils.length,
          present: pupils.filter((p) => p.value > 0).length,
          late: pupils.filter((p) => p.late).length,
          // Pupils the gate saw arrive (S13 home: "Today at the gate").
          scanned: pupils.filter((p) => p.arrived !== "").length,
          absent: pupils.filter((p) => p.value === 0).length,
          halfDay: pupils.filter((p) => p.value === 0.5).length,
          registersConfirmed: classesList.filter((c) => c.register !== "open").length,
          registers: classesList.length,
        },
        classes: classesList,
        feed: feedRows.flatMap((r) => {
          const p = byId.get(r.pupilId);
          return p ? [{ id: p.id, name: p.name, className: p.className, time: p.arrived, late: p.late }] : [];
        }),
        // Absentees: not here at all, or only half the day.
        absentees: openDay ? pupils.filter((p) => p.value < 1) : [],
      };
    },
    db,
  );
}

export function absenteesCsv(day: string, absentees: PupilDay[]): string {
  return toCsv([
    ["date", "pupil", "school_id", "class", "mark", "arrived", "left"],
    ...absentees.map((p) => [day, p.name, p.admissionNumber, p.className, markLabel(p.state), p.arrived, p.left]),
  ]);
}
