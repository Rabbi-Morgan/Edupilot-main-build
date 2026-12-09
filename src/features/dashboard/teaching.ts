// A teacher's day on the home dashboard (Figma A01 Class Teacher and Subject Teacher): today's
// register for their own classes, the score sheets they owe, comments, and their own class's
// absentees. Only the person's own classes and subjects are read (staff record → assignments).
import { and, count, eq, inArray, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classRegisters, pupilComments, pupils, subjectResults } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import { dayValue, markLabel, markState } from "@/features/attendance/marks";
import { registerStatus, type RegisterStatus } from "@/features/attendance/register";
import { activePupils, marksFor } from "@/features/attendance/shared";
import { schoolNow } from "@/features/attendance/settings";
import { openDaysIn } from "@/features/calendar/open-days";
import { absenceStatusesIn } from "@/features/notices/absence";
import { can, type Actor } from "@/features/permissions/actor";
import { allArms, openTerm, teachingOf, type Arm, type OpenTerm } from "@/features/results/access";
import { sheetsOf, type SheetListRow } from "@/features/results/sheets";
import { InputError } from "@/lib/input-error";
import type { AbsenteeRow } from "./school-day";
import { noticeChip } from "./rules";

export type Chip = { label: string; tone: ChipTone };
export type TaskRow = {
  key: string;
  className: string;
  subject: string;
  nextStep: string;
  status: Chip;
  action: { label: string; href: string; primary: boolean } | null;
};
export type CommentProgress = { armId: string; armLabel: string; subjectId: string | null; subjectName: string; written: number; pupils: number };

export type Teaching = {
  term: OpenTerm | null;
  classArms: Arm[];
  subjectNames: string[];
  tasks: TaskRow[];
  registers: { armId: string; label: string; status: RegisterStatus }[];
  sheets: SheetListRow[];
  subjectComments: CommentProgress[];
  classComments: CommentProgress[];
  // Own classes whose every sheet is submitted (Figma "Report cards 0 of 1").
  classesComplete: number;
  absentees: AbsenteeRow[];
  openDay: boolean;
};

const SHEET_STEP: Record<SheetListRow["status"], { next: string; chip: Chip }> = {
  not_started: { next: "Scores not yet entered", chip: { label: "Scores due", tone: "info" } },
  draft: { next: "Draft saved, not yet submitted", chip: { label: "Scores due", tone: "info" } },
  submitted: { next: "Submitted, waiting for approval", chip: { label: "Submitted", tone: "success" } },
  approved: { next: "Approved", chip: { label: "Approved", tone: "success" } },
};

// null when the person teaches nothing (no staff record or no assignments).
export async function myTeaching(actor: Actor, now = new Date(), db: Db = getDb()): Promise<Teaching | null> {
  const entersScores = can(actor, "scores.enter");
  const takesRegister = can(actor, "attendance.take");
  if (!entersScores && !takesRegister) return null;
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const teaching = await teachingOf(tx, actor.userId);
      const ownIds = teaching.classArms;
      const taughtArmIds = new Set([...teaching.subjectArms].map((k) => k.split(":")[0]));
      const arms = (await allArms(tx)).filter((a) => ownIds.has(a.id) || taughtArmIds.has(a.id));
      if (arms.length === 0) return null;
      const classArms = arms.filter((a) => ownIds.has(a.id));
      const term = await openTerm(tx).catch((error: unknown) => {
        if (error instanceof InputError) return null;
        throw error;
      });

      const sheets =
        entersScores && term
          ? await sheetsOf(tx, term.id, arms, (armId, subjectId) => teaching.classArms.has(armId) || teaching.subjectArms.has(`${armId}:${subjectId}`))
          : [];
      const subjectComments = term ? await subjectCommentProgress(tx, term.id, sheets) : [];
      const classComments = entersScores && term ? await classCommentProgress(tx, term.id, classArms) : [];

      const { settings, clock } = await schoolNow(tx, now);
      const openDay = (await openDaysIn(tx, clock.day, clock.day)).length === 1;
      let registers: Teaching["registers"] = [];
      let absentees: AbsenteeRow[] = [];
      if (takesRegister && classArms.length) {
        const confirmed = new Set(
          (
            await tx
              .select({ armId: classRegisters.classArmId })
              .from(classRegisters)
              .where(and(eq(classRegisters.day, clock.day), inArray(classRegisters.classArmId, classArms.map((a) => a.id))))
          ).map((r) => r.armId),
        );
        registers = openDay
          ? classArms.map((a) => ({ armId: a.id, label: a.label, status: registerStatus(confirmed.has(a.id), clock.day, clock, settings) }))
          : [];
        if (openDay) {
          const kids = await activePupils(tx, inArray(pupils.classArmId, classArms.map((a) => a.id)));
          const marks = await marksFor(tx, clock.day, kids.map((k) => k.id));
          const away = kids.filter((k) => dayValue(marks.get(k.id)) < 1);
          const { statuses } = await absenceStatusesIn(tx, clock.day, away.map((k) => k.id));
          absentees = away.map((k) => {
            const state = markState(marks.get(k.id));
            return { id: k.id, name: k.name, className: k.className, mark: markLabel(state), state, notice: noticeChip(statuses.get(k.id)) };
          });
        }
      }

      const sheetsByArm = new Map<string, SheetListRow[]>();
      for (const s of sheets) sheetsByArm.set(s.armId, [...(sheetsByArm.get(s.armId) ?? []), s]);
      const classesComplete = classArms.filter((a) => {
        const own = sheetsByArm.get(a.id) ?? [];
        return own.length > 0 && own.every((s) => s.status === "submitted" || s.status === "approved");
      }).length;

      return {
        term,
        classArms,
        subjectNames: [...new Set(sheets.filter((s) => teaching.subjectArms.has(`${s.armId}:${s.subjectId}`)).map((s) => s.subjectName))],
        tasks: taskRows(registers, sheets, classComments),
        registers,
        sheets,
        subjectComments,
        classComments,
        classesComplete,
        absentees,
        openDay,
      };
    },
    db,
  );
}

// "My classes today" (Figma): the register first, then each sheet still owed, then class
// comments. Submitted and approved sheets drop off the list.
function taskRows(registers: Teaching["registers"], sheets: SheetListRow[], classComments: CommentProgress[]): TaskRow[] {
  const rows: TaskRow[] = [];
  for (const r of registers) {
    const open = r.status === "open";
    rows.push({
      key: `register:${r.armId}`,
      className: r.label,
      subject: "Class register",
      nextStep: open ? "Today's register is not confirmed" : r.status === "confirmed" ? "Register confirmed" : "Day ended; marks kept as they were",
      status: open ? { label: "To confirm", tone: "warning" } : r.status === "confirmed" ? { label: "Confirmed", tone: "success" } : { label: "Closed", tone: "neutral" },
      action: open ? { label: "Open register", href: `/attendance/register?arm=${r.armId}`, primary: true } : null,
    });
  }
  for (const s of sheets) {
    if (s.status === "submitted" || s.status === "approved") continue;
    const step = SHEET_STEP[s.status];
    rows.push({
      key: `sheet:${s.armId}:${s.subjectId}`,
      className: s.armLabel,
      subject: s.subjectName,
      nextStep: step.next,
      status: step.chip,
      action: { label: "Enter scores", href: `/results/entry?arm=${s.armId}&subject=${s.subjectId}`, primary: false },
    });
  }
  for (const c of classComments) {
    if (c.pupils > 0 && c.written >= c.pupils) continue;
    rows.push({
      key: `comment:${c.armId}`,
      className: c.armLabel,
      subject: "Class comment",
      nextStep: c.written ? `${c.written} of ${c.pupils} written` : "Written after all scores are in",
      status: c.written ? { label: "In progress", tone: "info" } : { label: "Not started", tone: "neutral" },
      action: { label: "Open", href: `/results/class-comment?arm=${c.armId}`, primary: false },
    });
  }
  // The first thing to do gets the filled button (Figma: one primary action per table).
  const first = rows.find((r) => r.action);
  if (first?.action) first.action.primary = true;
  for (const r of rows) if (r !== first && r.action) r.action.primary = false;
  return rows;
}

// Subject comments written per sheet (the comment column of score entry).
async function subjectCommentProgress(tx: TenantTx, termId: string, sheets: SheetListRow[]): Promise<CommentProgress[]> {
  if (sheets.length === 0) return [];
  const rows = await tx
    .select({ armId: subjectResults.classArmId, subjectId: subjectResults.subjectId, n: count() })
    .from(subjectResults)
    .where(
      and(
        eq(subjectResults.termId, termId),
        inArray(subjectResults.classArmId, [...new Set(sheets.map((s) => s.armId))]),
        ne(subjectResults.comment, ""),
      ),
    )
    .groupBy(subjectResults.classArmId, subjectResults.subjectId);
  const written = new Map(rows.map((r) => [`${r.armId}:${r.subjectId}`, r.n]));
  return sheets.map((s) => ({
    armId: s.armId,
    armLabel: s.armLabel,
    subjectId: s.subjectId,
    subjectName: s.subjectName,
    written: written.get(`${s.armId}:${s.subjectId}`) ?? 0,
    pupils: s.pupils,
  }));
}

// Class teacher comments written per own class.
async function classCommentProgress(tx: TenantTx, termId: string, arms: Arm[]): Promise<CommentProgress[]> {
  const out: CommentProgress[] = [];
  for (const arm of arms) {
    const kids = await activePupils(tx, eq(pupils.classArmId, arm.id));
    const [row] = kids.length
      ? await tx
          .select({ n: count() })
          .from(pupilComments)
          .where(and(eq(pupilComments.termId, termId), inArray(pupilComments.pupilId, kids.map((k) => k.id)), ne(pupilComments.classTeacherComment, "")))
      : [{ n: 0 }];
    out.push({ armId: arm.id, armLabel: arm.label, subjectId: null, subjectName: "Class comment", written: row.n, pupils: kids.length });
  }
  return out;
}
