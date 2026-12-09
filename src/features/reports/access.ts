// Who may see report cards, and for which term (owner's choice for S8):
//   - "Print report cards" (Administrator, Director, Management, Administration), "Approve
//     results" and "Edit any score or comment": every class;
//   - a class teacher ("Enter scores" + class teacher of the arm): a preview of their own class.
// Report cards of a class print only once its results are approved; before that every card
// shows "Preview · not approved yet" (plan S8: "preview before approval").
import { desc, eq } from "drizzle-orm";
import { academicSessions, terms } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { ForbiddenError, can, type Actor } from "@/features/permissions/actor";
import { teachingOf } from "@/features/results/access";
import { termName } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";

export function seesEveryClass(actor: Actor): boolean {
  return can(actor, "reports.print") || can(actor, "results.approve") || can(actor, "results.edit_any");
}

export function mayOpenReports(actor: Actor): boolean {
  return seesEveryClass(actor) || can(actor, "scores.enter");
}

// The arms this person may see report cards for: null = every arm.
export async function visibleArms(tx: TenantTx, actor: Actor): Promise<Set<string> | null> {
  if (seesEveryClass(actor)) return null;
  if (!can(actor, "scores.enter")) throw new ForbiddenError("reports.print");
  return (await teachingOf(tx, actor.userId)).classArms;
}

export async function assertArmReports(tx: TenantTx, actor: Actor, armId: string): Promise<void> {
  const arms = await visibleArms(tx, actor);
  if (arms && !arms.has(armId)) throw new ForbiddenError("reports.print, or class teacher of this class");
}

export type ReportTerm = { id: string; label: string; sessionName: string; termLabel: string; opensOn: string; closesOn: string };

const TERM_FIELDS = {
  id: terms.id,
  number: terms.number,
  opensOn: terms.opensOn,
  closesOn: terms.closesOn,
  status: terms.status,
  sessionName: academicSessions.name,
};

type TermRow = { id: string; number: number; opensOn: string; closesOn: string; status: string; sessionName: string };

function toReportTerm(row: TermRow): ReportTerm {
  const termLabel = termName(row.number);
  return { id: row.id, label: `${termLabel} ${row.sessionName}`, sessionName: row.sessionName, termLabel, opensOn: row.opensOn, closesOn: row.closesOn };
}

// Every term, newest first, for the term picker. Report cards of a closed term stay printable.
export async function allTerms(tx: TenantTx): Promise<ReportTerm[]> {
  const rows = await tx
    .select(TERM_FIELDS)
    .from(terms)
    .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
    .orderBy(desc(terms.opensOn));
  return rows.map(toReportTerm);
}

// The chosen term, or the open term, or the most recent one.
export async function reportTerm(tx: TenantTx, termId: string | undefined): Promise<{ term: ReportTerm; terms: ReportTerm[] }> {
  const list = await allTerms(tx);
  if (list.length === 0) throw new InputError("No terms yet. An Administrator adds a session in School setup → Terms and sessions.");
  if (termId) {
    const chosen = list.find((t) => t.id === termId);
    if (!chosen) throw new InputError("That term was not found.");
    return { term: chosen, terms: list };
  }
  const [open] = await tx
    .select({ id: terms.id })
    .from(terms)
    .where(eq(terms.status, "open"));
  return { term: list.find((t) => t.id === open?.id) ?? list[0], terms: list };
}

// The first day of the term after this one ("Next term begins"), or null if not set up yet.
export function nextTermOpens(list: ReportTerm[], term: ReportTerm): string | null {
  const later = list.filter((t) => t.opensOn > term.opensOn).sort((a, b) => a.opensOn.localeCompare(b.opensOn));
  return later[0]?.opensOn ?? null;
}
