// What each parent-portal page reads (Figma A09: Home, Results, Attendance, Fees). Every
// function starts with myChildren(), so a parent only ever reads their own children; a pupil id
// that is not theirs gives child: null and the page shows "not found".
import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceMarks, broadcasts, messages } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { schoolClock } from "@/features/attendance/clock";
import { readSettings } from "@/features/attendance/settings";
import { markState, type MarkState } from "@/features/attendance/marks";
import { isLate } from "@/features/attendance/settings";
import { openDaysIn } from "@/features/calendar/open-days";
import { feeToday } from "@/features/fees/block";
import { bankDetails } from "@/features/fees/emails";
import type { InvoiceRow } from "@/features/fees/ledger";
import type { Actor } from "@/features/permissions/actor";
import { approvedPupilCard, type ClassCards } from "@/features/reports/cards";
import type { ReportTerm } from "@/features/reports/access";
import { myChildren, photoUrlFor, type Child } from "./children";
import { childInvoices, childSummaries, releasedTerms, termSoFar, type ChildSummary } from "./summary";

export type Notice = { id: string; title: string; body: string; sentOn: Date };

// Broadcasts (S10 "important notices") meant for at least one of these children: every parent,
// a child's level, or a child's class. Shown whether or not the email reached the parent.
async function noticesFor(tx: TenantTx, children: Child[], limit: number): Promise<Notice[]> {
  const levels = [...new Set(children.map((c) => c.level).filter((l): l is string => Boolean(l)))];
  const arms = [...new Set(children.map((c) => c.armId).filter((a): a is string => Boolean(a)))];
  const match = [eq(broadcasts.audience, "all")];
  if (levels.length) match.push(and(eq(broadcasts.audience, "levels"), sql`${broadcasts.targets} && ${sql.param(levels)}::text[]`)!);
  if (arms.length) match.push(and(eq(broadcasts.audience, "classes"), sql`${broadcasts.targets} && ${sql.param(arms)}::text[]`)!);
  const rows = await tx
    .select({ id: broadcasts.id, title: broadcasts.title, body: broadcasts.body, sentOn: broadcasts.createdAt })
    .from(broadcasts)
    .where(or(...match))
    .orderBy(desc(broadcasts.createdAt))
    .limit(limit);
  return rows;
}

export type ParentHome = {
  children: Child[];
  child: Child | null;
  summaries: Map<string, ChildSummary>;
  term: ReportTerm | null;
  today: string;
  notices: Notice[];
};

export async function getParentHome(actor: Actor, childId: string | undefined, now = new Date(), db: Db = getDb()): Promise<ParentHome> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children, child } = await myChildren(tx, actor, childId);
      const summaries = await childSummaries(
        tx,
        children.map((c) => c.id),
        now,
      );
      const { term, today } = await termSoFar(tx, now);
      return { children, child, summaries, term, today, notices: await noticesFor(tx, children, 5) };
    },
    db,
  );
}

export async function getParentNotices(actor: Actor, db: Db = getDb()): Promise<{ children: Child[]; notices: Notice[] }> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children } = await myChildren(tx, actor);
      return { children, notices: await noticesFor(tx, children, 50) };
    },
    db,
  );
}

export type ChildResults = {
  children: Child[];
  child: Child | null;
  terms: ReportTerm[];
  term: ReportTerm | null;
  // Unpaid school fees: the card is hidden and this explains why (brief 14.3).
  blocked: { amount: number; bank: Awaited<ReturnType<typeof bankDetails>> } | null;
  card: ClassCards | null;
};

export async function getChildResults(actor: Actor, childId: string | undefined, termId: string | undefined, now = new Date(), db: Db = getDb()): Promise<ChildResults> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children, child } = await myChildren(tx, actor, childId);
      const empty = { children, child, terms: [], term: null, blocked: null, card: null };
      if (!child) return empty;
      const terms = await releasedTerms(tx, child.id);
      const term = (termId ? terms.find((t) => t.id === termId) : terms[0]) ?? null;
      if (!term) return { ...empty, terms };
      // The fee block is checked every time a result is opened (brief 14.3).
      const summary = (await childSummaries(tx, [child.id], now)).get(child.id)!;
      if (summary.blockedAmount !== null) {
        return { ...empty, terms, term, blocked: { amount: summary.blockedAmount, bank: await bankDetails(tx) } };
      }
      return { ...empty, terms, term, card: await approvedPupilCard(tx, child.id, term.id, photoUrlFor) };
    },
    db,
  );
}

export type AttendanceDay = { day: string; state: MarkState; arrived: string | null; late: boolean; noticeTo: string | null };

export type ChildAttendance = {
  children: Child[];
  child: Child | null;
  term: ReportTerm | null;
  summary: ChildSummary | null;
  late: number;
  // Open days of the term so far, newest first. Today only once it has a mark, so a child is not
  // shown absent before the register is taken.
  days: AttendanceDay[];
};

export async function getChildAttendance(actor: Actor, childId: string | undefined, now = new Date(), db: Db = getDb()): Promise<ChildAttendance> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children, child } = await myChildren(tx, actor, childId);
      const range = await termSoFar(tx, now);
      if (!child || !range.term) return { children, child, term: range.term, summary: null, late: 0, days: [] };
      const settings = await readSettings(tx);
      const open = await openDaysIn(tx, range.from, range.to);
      const marks = await tx
        .select()
        .from(attendanceMarks)
        .where(and(eq(attendanceMarks.pupilId, child.id), gte(attendanceMarks.day, range.from), lte(attendanceMarks.day, range.to)));
      // Absence messages sent (S10), so the list can say "Notice sent to Mrs Okafor".
      const notices = await tx
        .select({ dedupeKey: messages.dedupeKey, name: messages.recipientName })
        .from(messages)
        .where(and(eq(messages.pupilId, child.id), eq(messages.type, "absence"), eq(messages.status, "sent")));
      const noticeOn = new Map<string, string>();
      for (const n of notices) {
        const day = n.dedupeKey?.split(":")[2];
        if (day) noticeOn.set(day, n.name);
      }
      const today = schoolClock(now, settings.timeZone).day;
      const days: AttendanceDay[] = open
        .filter((d) => d < today || marks.some((m) => m.day === d))
        .reverse()
        .map((day) => {
          const mark = marks.find((m) => m.day === day);
          const arrived = mark?.arrivedAt ? schoolClock(mark.arrivedAt, settings.timeZone).time : null;
          return { day, state: markState(mark), arrived, late: Boolean(arrived && isLate(arrived, settings)), noticeTo: noticeOn.get(day) ?? null };
        });
      const summary = (await childSummaries(tx, [child.id], now)).get(child.id)!;
      return { children, child, term: range.term, summary, late: days.filter((d) => d.late).length, days };
    },
    db,
  );
}

export type ChildFees = {
  children: Child[];
  child: Child | null;
  summary: ChildSummary | null;
  invoices: InvoiceRow[];
  today: string;
  bank: Awaited<ReturnType<typeof bankDetails>>;
};

export async function getChildFees(actor: Actor, childId: string | undefined, now = new Date(), db: Db = getDb()): Promise<ChildFees> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children, child } = await myChildren(tx, actor, childId);
      const bank = await bankDetails(tx);
      const { today } = await feeToday(tx, now);
      if (!child) return { children, child, summary: null, invoices: [], today, bank };
      const summary = (await childSummaries(tx, [child.id], now)).get(child.id)!;
      return { children, child, summary, invoices: await childInvoices(tx, child.id, now), today, bank };
    },
    db,
  );
}
