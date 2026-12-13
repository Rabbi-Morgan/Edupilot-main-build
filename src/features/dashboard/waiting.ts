// What is waiting for a decision (Figma A01 Director "Needs your attention", Administrator and
// Administration "Approval queue"). Each list is loaded only for people allowed to see it, by
// the same services the full pages use.
import { getDb, type Db } from "@/db/client";
import { listApplications } from "@/features/admissions/applications";
import { listPending } from "@/features/calendar/events";
import { can, type Actor } from "@/features/permissions/actor";
import { listApprovals } from "@/features/results/approval";
import { InputError } from "@/lib/input-error";

export type ReadyClass = { armId: string; label: string; subjects: number; classTeacher: string };

export type Waiting = {
  // Classes whose every score sheet is in, waiting for the Director. null: not shown.
  resultsReady: ReadyClass[] | null;
  // Classes with some sheets in and some still missing.
  resultsInProgress: number;
  calendarPending: { id: string; title: string; startsOn: string }[] | null;
  newApplications: number | null;
};

export function seesResultsQueue(actor: Actor): boolean {
  return can(actor, "results.approve") || can(actor, "results.edit_any");
}

export async function waitingItems(actor: Actor, db: Db = getDb()): Promise<Waiting> {
  const [results, calendar, applications] = await Promise.all([
    seesResultsQueue(actor) ? listApprovals(actor, db, { averages: false }).catch(noOpenTerm) : null,
    can(actor, "calendar.approve") || can(actor, "calendar.manage") ? listPending(actor, db) : null,
    can(actor, "admissions.view") ? listApplications(actor, {}, db) : null,
  ]);
  return {
    resultsReady: results
      ? results.rows
          .filter((r) => r.status === "ready")
          .map((r) => ({ armId: r.arm.id, label: r.arm.label, subjects: r.subjects, classTeacher: r.classTeacher }))
      : null,
    resultsInProgress: results ? results.rows.filter((r) => r.status === "missing").length : 0,
    calendarPending: calendar ? calendar.map((e) => ({ id: e.id, title: e.title, startsOn: e.startsOn })) : null,
    newApplications: applications ? applications.counts.received : null,
  };
}

// Between terms there is nothing to approve; the home still opens.
function noOpenTerm(error: unknown): null {
  if (error instanceof InputError) return null;
  throw error;
}
