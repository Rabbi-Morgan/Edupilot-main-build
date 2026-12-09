// Days present per pupil over a date range, counting halves (plan S6). For report cards (S8)
// and the parent portal (S11): "Present 57.5 of 60 days". Only open days count.
import { and, gte, inArray, lte } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceMarks } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { openDaysIn } from "@/features/calendar/open-days";
import { dayValue } from "./marks";

export type AttendanceTotal = { openDays: number; present: number };

export async function attendanceTotals(
  schoolId: string,
  pupilIds: string[],
  from: string,
  to: string,
  db: Db = getDb(),
): Promise<Map<string, AttendanceTotal>> {
  return withSchool(schoolId, (tx) => attendanceTotalsIn(tx, pupilIds, from, to), db);
}

// The same inside a transaction that already has the school set (S8 report cards).
export async function attendanceTotalsIn(
  tx: TenantTx,
  pupilIds: string[],
  from: string,
  to: string,
): Promise<Map<string, AttendanceTotal>> {
  const open = new Set(await openDaysIn(tx, from, to));
  const totals = new Map(pupilIds.map((id) => [id, { openDays: open.size, present: 0 }]));
  if (pupilIds.length === 0) return totals;
  const rows = await tx
    .select()
    .from(attendanceMarks)
    .where(and(inArray(attendanceMarks.pupilId, pupilIds), gte(attendanceMarks.day, from), lte(attendanceMarks.day, to)));
  for (const row of rows) {
    const total = totals.get(row.pupilId);
    if (total && open.has(row.day)) total.present += dayValue(row);
  }
  return totals;
}
