// Today at the school for the home dashboards: attendance, the gate, absentees with their
// caring message, and pupil numbers. Reuses the attendance monitor (S6) and the absence
// messages (S10), so the home shows the same numbers as those pages.
import { and, count, eq, gte } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { pupils, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { attendanceDay } from "@/features/attendance/overview";
import { markLabel, type MarkState } from "@/features/attendance/marks";
import { absenceStatuses } from "@/features/notices/absence";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { noticeChip } from "./rules";

export type AbsenteeRow = {
  id: string;
  name: string;
  className: string;
  mark: string;
  state: MarkState;
  notice: ReturnType<typeof noticeChip>;
};

export type SchoolDay = {
  day: string;
  openDay: boolean;
  lateAfter: string;
  expected: number;
  present: number;
  absent: number;
  late: number;
  scanned: number;
  absentees: AbsenteeRow[];
  // Absent pupils whose family has not had the caring message yet.
  noticeNotSent: number;
  noticesOn: boolean;
};

// Needs "See attendance and absentees" (checked by attendanceDay).
export async function schoolDay(actor: Actor, now = new Date(), db: Db = getDb()): Promise<SchoolDay> {
  const day = await attendanceDay(actor, null, now, db);
  const ids = day.absentees.map((p) => p.id);
  const { on, statuses } = await absenceStatuses(actor, day.day, ids, db);
  const absentees = day.absentees.map((p) => ({
    id: p.id,
    name: p.name,
    className: p.className,
    mark: markLabel(p.state),
    state: p.state,
    notice: noticeChip(statuses.get(p.id)),
  }));
  return {
    day: day.day,
    openDay: day.openDay,
    lateAfter: day.lateAfter,
    expected: day.totals.expected,
    present: day.totals.present,
    absent: day.totals.absent,
    late: day.totals.late,
    scanned: day.totals.scanned,
    absentees,
    noticeNotSent: absentees.filter((a) => a.state === "absent" && !statuses.has(a.id)).length,
    noticesOn: on,
  };
}

// Active pupils, and how many joined since the open term began (Figma A01 Director "+6 this
// term"). Needs "See pupils".
export async function pupilNumbers(actor: Actor, db: Db = getDb()): Promise<{ total: number; newThisTerm: number | null }> {
  assertCan(actor, "pupils.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [all] = await tx.select({ n: count() }).from(pupils).where(eq(pupils.status, "active"));
      const [term] = await tx.select({ opensOn: terms.opensOn }).from(terms).where(eq(terms.status, "open"));
      if (!term) return { total: all.n, newThisTerm: null };
      const [fresh] = await tx
        .select({ n: count() })
        .from(pupils)
        .where(and(eq(pupils.status, "active"), gte(pupils.admissionDate, term.opensOn)));
      return { total: all.n, newThisTerm: fresh.n };
    },
    db,
  );
}
