// Who may enter which results (owner's choice for S7), checked on the server:
//   - a subject teacher: the class arms and subjects assigned to them (subject_teachers);
//   - a class teacher: every subject of their own arm, and its class teacher comments;
//   - "Edit any score or comment" (Administrator): everything, at any time;
//   - "Approve results" (Director, Management): can see every sheet, approve, reopen, and write
//     the Head of School comment.
// Results are entered for the open term only (School setup → Terms and sessions).
import { and, eq, inArray } from "drizzle-orm";
import { academicSessions, armClassTeachers, classArms, classes, pupilSubjects, pupils, staff, subjectTeachers, subjects, terms } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { ForbiddenError, can, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { isLevel, type Level } from "@/features/setup/levels";
import { termName } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";

export type OpenTerm = { id: string; label: string };

export async function openTerm(tx: TenantTx): Promise<OpenTerm> {
  const [row] = await tx
    .select({ id: terms.id, number: terms.number, sessionName: academicSessions.name })
    .from(terms)
    .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
    .where(eq(terms.status, "open"));
  if (!row) throw new InputError("No term is open. An Administrator opens a term in School setup → Terms and sessions.");
  return { id: row.id, label: `${termName(row.number)} ${row.sessionName}` };
}

export type Teaching = { classArms: Set<string>; subjectArms: Set<string> };

const sheetKey = (armId: string, subjectId: string) => `${armId}:${subjectId}`;

// The arms this person is class teacher of and the arm + subject pairs they teach.
export async function teachingOf(tx: TenantTx, userId: string): Promise<Teaching> {
  const own = await tx
    .select({ armId: armClassTeachers.classArmId })
    .from(armClassTeachers)
    .innerJoin(staff, eq(staff.id, armClassTeachers.staffId))
    .where(eq(staff.userId, userId));
  const taught = await tx
    .select({ armId: subjectTeachers.classArmId, subjectId: subjectTeachers.subjectId })
    .from(subjectTeachers)
    .innerJoin(staff, eq(staff.id, subjectTeachers.staffId))
    .where(eq(staff.userId, userId));
  return {
    classArms: new Set(own.map((r) => r.armId)),
    subjectArms: new Set(taught.map((r) => sheetKey(r.armId, r.subjectId))),
  };
}

export function canEditSheet(actor: Actor, teaching: Teaching, armId: string, subjectId: string): boolean {
  if (can(actor, "results.edit_any")) return true;
  if (!can(actor, "scores.enter")) return false;
  return teaching.classArms.has(armId) || teaching.subjectArms.has(sheetKey(armId, subjectId));
}

export function canEditClassComments(actor: Actor, teaching: Teaching, armId: string): boolean {
  if (can(actor, "results.edit_any")) return true;
  return can(actor, "scores.enter") && teaching.classArms.has(armId);
}

// Refuses on the server; the menu only hides links.
export async function assertSheetAccess(tx: TenantTx, actor: Actor, armId: string, subjectId: string, mode: "view" | "edit") {
  const teaching = await teachingOf(tx, actor.userId);
  const editable = canEditSheet(actor, teaching, armId, subjectId);
  if (editable) return { teaching, editable };
  if (mode === "view" && can(actor, "results.approve")) return { teaching, editable };
  throw new ForbiddenError("scores.enter, assigned classes and subjects only");
}

export type Arm = { id: string; label: string; level: Level };

export async function armInfo(tx: TenantTx, armId: string): Promise<Arm> {
  const [row] = await tx
    .select({ id: classArms.id, armName: classArms.name, className: classes.name, level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .where(eq(classArms.id, armId));
  if (!row || !isLevel(row.level)) throw new InputError("That class was not found.");
  return { id: row.id, label: armDisplayName(row.className, row.armName), level: row.level };
}

export async function allArms(tx: TenantTx): Promise<Arm[]> {
  const rows = await tx
    .select({ id: classArms.id, armName: classArms.name, className: classes.name, level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .orderBy(classes.name, classArms.name);
  return rows.filter((r) => isLevel(r.level)).map((r) => ({ id: r.id, label: armDisplayName(r.className, r.armName), level: r.level as Level }));
}

// The subjects an arm takes: those its active pupils take (pupil_subjects), by name.
export async function armSubjects(tx: TenantTx, armIds: string[]): Promise<Map<string, { id: string; name: string }[]>> {
  const out = new Map<string, { id: string; name: string }[]>();
  if (armIds.length === 0) return out;
  const rows = await tx
    .selectDistinct({ armId: pupils.classArmId, id: subjects.id, name: subjects.name })
    .from(pupilSubjects)
    .innerJoin(pupils, eq(pupils.id, pupilSubjects.pupilId))
    .innerJoin(subjects, eq(subjects.id, pupilSubjects.subjectId))
    .where(and(eq(pupils.status, "active"), inArray(pupils.classArmId, armIds)))
    .orderBy(subjects.name);
  for (const r of rows) {
    if (!r.armId) continue;
    out.set(r.armId, [...(out.get(r.armId) ?? []), { id: r.id, name: r.name }]);
  }
  return out;
}

export type ResultPupil = { id: string; name: string };

// The active pupils of an arm who take the subject (or every active pupil when subjectId is null).
export async function armPupils(tx: TenantTx, armId: string, subjectId: string | null): Promise<ResultPupil[]> {
  const base = tx
    .select({ id: pupils.id, firstName: pupils.firstName, lastName: pupils.lastName })
    .from(pupils);
  const rows = subjectId
    ? await base
        .innerJoin(pupilSubjects, and(eq(pupilSubjects.pupilId, pupils.id), eq(pupilSubjects.subjectId, subjectId)))
        .where(and(eq(pupils.status, "active"), eq(pupils.classArmId, armId)))
        .orderBy(pupils.firstName, pupils.lastName)
    : await base.where(and(eq(pupils.status, "active"), eq(pupils.classArmId, armId))).orderBy(pupils.firstName, pupils.lastName);
  return rows.map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}` }));
}

export async function subjectName(tx: TenantTx, subjectId: string): Promise<string> {
  const [row] = await tx.select({ name: subjects.name }).from(subjects).where(eq(subjects.id, subjectId));
  if (!row) throw new InputError("That subject was not found.");
  return row.name;
}
