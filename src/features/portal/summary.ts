// The numbers on a child's card (Figma A09 Home, A09.d1): attendance this term, today's arrival,
// fee balance, the fee block and the latest released report card. Read for every child at once,
// since the desktop home shows a card per child.
import { and, eq, inArray } from "drizzle-orm";
import { attendanceMarks, classApprovals, invoices, subjectResults, terms } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { readSettings } from "@/features/attendance/settings";
import { schoolClock } from "@/features/attendance/clock";
import { attendanceTotalsIn } from "@/features/attendance/totals";
import { blockedPupils, feeToday } from "@/features/fees/block";
import { loadInvoices } from "@/features/fees/ledger";
import { allTerms, type ReportTerm } from "@/features/reports/access";

// The open term, and the days of it so far (to today, or to its last day once it has closed).
export async function termSoFar(tx: TenantTx, now: Date): Promise<{ term: ReportTerm | null; from: string; to: string; today: string; timeZone: string }> {
  const settings = await readSettings(tx);
  const today = schoolClock(now, settings.timeZone).day;
  const [open] = await tx.select({ id: terms.id }).from(terms).where(eq(terms.status, "open"));
  const term = open ? ((await allTerms(tx)).find((t) => t.id === open.id) ?? null) : null;
  if (!term) return { term: null, from: today, to: today, today, timeZone: settings.timeZone };
  return { term, from: term.opensOn, to: term.closesOn < today ? term.closesOn : today, today, timeZone: settings.timeZone };
}

// Terms whose report card a parent may open for this pupil: the class's results are approved
// (brief 15.1: "published terms only"). Newest first.
export async function releasedTerms(tx: TenantTx, pupilId: string): Promise<ReportTerm[]> {
  const rows = await tx
    .selectDistinct({ termId: subjectResults.termId })
    .from(subjectResults)
    .innerJoin(classApprovals, and(eq(classApprovals.termId, subjectResults.termId), eq(classApprovals.classArmId, subjectResults.classArmId)))
    .where(eq(subjectResults.pupilId, pupilId));
  const ids = new Set(rows.map((r) => r.termId));
  return (await allTerms(tx)).filter((t) => ids.has(t.id));
}

export type ChildSummary = {
  present: number;
  openDays: number;
  // Whole per cent, or null before the first open day of term.
  attendancePercent: number | null;
  daysAbsent: number;
  // Today's gate or register mark: "At school · 07:52", or null when there is none yet.
  today: string | null;
  balance: number;
  awaiting: number;
  // Unpaid school fees after the block date: results are hidden (S9 fee block).
  blockedAmount: number | null;
  latestReport: ReportTerm | null;
};

export async function childSummaries(tx: TenantTx, childIds: string[], now: Date): Promise<Map<string, ChildSummary>> {
  const out = new Map<string, ChildSummary>();
  if (childIds.length === 0) return out;
  const range = await termSoFar(tx, now);
  const totals = range.term ? await attendanceTotalsIn(tx, childIds, range.from, range.to) : new Map();
  const todayMarks = await tx
    .select({ pupilId: attendanceMarks.pupilId, arrivedAt: attendanceMarks.arrivedAt, morning: attendanceMarks.morning })
    .from(attendanceMarks)
    .where(and(inArray(attendanceMarks.pupilId, childIds), eq(attendanceMarks.day, range.today)));
  const { today } = await feeToday(tx, now);
  const bills = await loadInvoices(tx, inArray(invoices.pupilId, childIds), today);
  const blocked = await blockedPupils(tx, childIds, now);

  for (const id of childIds) {
    const t = totals.get(id) ?? { openDays: 0, present: 0 };
    const mark = todayMarks.find((m) => m.pupilId === id);
    const mine = bills.filter((b) => b.pupilId === id);
    const released = await releasedTerms(tx, id);
    out.set(id, {
      present: t.present,
      openDays: t.openDays,
      attendancePercent: t.openDays > 0 ? Math.round((t.present / t.openDays) * 100) : null,
      daysAbsent: Math.max(0, t.openDays - t.present),
      today: mark?.morning ? (mark.arrivedAt ? `At school · ${schoolClock(mark.arrivedAt, range.timeZone).time}` : "At school") : null,
      balance: mine.reduce((sum, b) => sum + b.balance, 0),
      awaiting: mine.reduce((sum, b) => sum + b.awaiting, 0),
      blockedAmount: blocked.get(id) ?? null,
      latestReport: released[0] ?? null,
    });
  }
  return out;
}

// Newest invoice first, for the fees page.
export async function childInvoices(tx: TenantTx, childId: string, now: Date) {
  const { today } = await feeToday(tx, now);
  const list = await loadInvoices(tx, eq(invoices.pupilId, childId), today);
  return list.sort((a, b) => (a.termOpensOn < b.termOpensOn ? 1 : -1));
}
