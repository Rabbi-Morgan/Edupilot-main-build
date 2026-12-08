// Teacher assignments (Figma A03.4 / A03.m4): who is class teacher of each arm, and who
// teaches each subject to each arm. One teacher per subject per arm, so S7 score entry
// knows exactly who may enter scores. Changing these needs "Manage school setup".
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { armClassTeachers, classArms, classes, staff, subjectTeachers, subjects } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { LEVELS } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";

const levelOrder = (level: string) => LEVELS.findIndex((l) => l.key === level);
const byLabel = (a: { label: string }, b: { label: string }) =>
  a.label.localeCompare(b.label, "en", { numeric: true, sensitivity: "base" });

async function armsWithClasses(tx: TenantTx) {
  const rows = await tx
    .select({ id: classArms.id, arm: classArms.name, className: classes.name, level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId));
  return rows
    .map((r) => ({ id: r.id, label: armDisplayName(r.className, r.arm), level: r.level }))
    .sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || byLabel(a, b));
}

export async function getAssignments(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "school.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const arms = await armsWithClasses(tx);
      const subjectRows = await tx.select({ id: subjects.id, name: subjects.name, level: subjects.level }).from(subjects);
      const teachers = await tx
        .select({ id: staff.id, fullName: staff.fullName, email: staff.email })
        .from(staff)
        .where(and(eq(staff.category, "teaching"), eq(staff.status, "active")));
      const classTeacherRows = await tx.select().from(armClassTeachers);
      const subjectRowsAssigned = await tx.select().from(subjectTeachers);

      const armLabel = (id: string) => arms.find((a) => a.id === id)?.label ?? "";
      const subjectName = (id: string) => subjectRows.find((s) => s.id === id)?.name ?? "";

      const byTeacher = teachers
        .map((t) => {
          const own = subjectRowsAssigned.filter((s) => s.staffId === t.id);
          return {
            ...t,
            classTeacherOf: classTeacherRows.filter((c) => c.staffId === t.id).map((c) => armLabel(c.classArmId)).sort((a, b) => byLabel({ label: a }, { label: b })),
            subjects: [...new Set(own.map((s) => subjectName(s.subjectId)))].sort(),
            arms: [...new Set(own.map((s) => armLabel(s.classArmId)))].sort((a, b) => byLabel({ label: a }, { label: b })),
            assignments: own.map((s) => ({ id: s.id, subject: subjectName(s.subjectId), arm: armLabel(s.classArmId) })),
          };
        })
        .sort((a, b) => a.fullName.localeCompare(b.fullName));

      // Subject × arm pairs of the same level with nobody teaching them (Figma warning banner).
      const unassigned = subjectRows
        .flatMap((s) =>
          arms
            .filter((a) => a.level === s.level)
            .filter((a) => !subjectRowsAssigned.some((x) => x.subjectId === s.id && x.classArmId === a.id))
            .map((a) => ({ subjectId: s.id, subject: s.name, armId: a.id, arm: a.label })),
        )
        .sort((a, b) => byLabel({ label: a.arm }, { label: b.arm }) || a.subject.localeCompare(b.subject));

      return {
        teachers: byTeacher,
        unassigned,
        arms,
        subjects: subjectRows.sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || a.name.localeCompare(b.name)),
        classTeachers: Object.fromEntries(classTeacherRows.map((c) => [c.classArmId, c.staffId])),
      };
    },
    db,
  );
}

// Class teacher per arm, for the Classes page (S2 gap #31): arm id → teacher name.
export async function classTeacherNames(schoolId: string, db: Db = getDb()) {
  return withSchool(
    schoolId,
    async (tx) => {
      const rows = await tx
        .select({ armId: armClassTeachers.classArmId, name: staff.fullName })
        .from(armClassTeachers)
        .innerJoin(staff, eq(staff.id, armClassTeachers.staffId));
      return new Map(rows.map((r) => [r.armId, r.name]));
    },
    db,
  );
}

async function loadTeacher(tx: TenantTx, staffId: string) {
  const [teacher] = await tx.select().from(staff).where(eq(staff.id, staffId));
  if (!teacher) throw new InputError("That staff member no longer exists.");
  if (teacher.category !== "teaching") throw new InputError(`${teacher.fullName} is not in the Teaching category.`);
  if (teacher.status !== "active") throw new InputError(`${teacher.fullName} is not active.`);
  return teacher;
}

// Makes `staffId` class teacher of `armIds` (only those), replacing any other teacher there.
export async function setClassTeacherArms(actor: Actor, staffId: string, armIds: string[], db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const teacher = await loadTeacher(tx, staffId);
      const arms = await armsWithClasses(tx);
      const wanted = [...new Set(armIds)];
      if (wanted.some((id) => !arms.some((a) => a.id === id))) throw new InputError("That class no longer exists.");
      const before = await tx.select().from(armClassTeachers).where(eq(armClassTeachers.staffId, staffId));

      await tx.delete(armClassTeachers).where(eq(armClassTeachers.staffId, staffId));
      if (wanted.length) {
        await tx.delete(armClassTeachers).where(inArray(armClassTeachers.classArmId, wanted));
        await tx.insert(armClassTeachers).values(wanted.map((classArmId) => ({ schoolId: actor.schoolId, classArmId, staffId })));
      }
      const labels = (ids: string[]) => arms.filter((a) => ids.includes(a.id)).map((a) => a.label);
      await auditAs(tx, actor, {
        action: "assignment.class_teacher",
        summary: `Set ${teacher.fullName} as class teacher of ${labels(wanted).join(", ") || "no class"}`,
        recordType: "staff",
        recordId: staffId,
        recordLabel: teacher.fullName,
        oldValue: labels(before.map((b) => b.classArmId)),
        newValue: labels(wanted),
      });
    },
    db,
  );
}

// `staffId` teaches `subjectId` to each of `armIds`. Replaces whoever taught it there.
export async function assignSubject(
  actor: Actor,
  input: { staffId: string; subjectId: string; armIds: string[] },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "school.manage");
  if (input.armIds.length === 0) throw new InputError("Tick at least one class.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const teacher = await loadTeacher(tx, input.staffId);
      const [subject] = await tx.select().from(subjects).where(eq(subjects.id, input.subjectId));
      if (!subject) throw new InputError("That subject no longer exists.");
      const arms = (await armsWithClasses(tx)).filter((a) => input.armIds.includes(a.id));
      if (arms.length !== new Set(input.armIds).size) throw new InputError("That class no longer exists.");
      if (arms.some((a) => a.level !== subject.level)) throw new InputError(`${subject.name} is only offered at its own level.`);

      const previous = await tx
        .select({ classArmId: subjectTeachers.classArmId, name: staff.fullName })
        .from(subjectTeachers)
        .innerJoin(staff, eq(staff.id, subjectTeachers.staffId))
        .where(and(eq(subjectTeachers.subjectId, subject.id), inArray(subjectTeachers.classArmId, input.armIds)));
      await tx
        .insert(subjectTeachers)
        .values(arms.map((a) => ({ schoolId: actor.schoolId, staffId: teacher.id, subjectId: subject.id, classArmId: a.id })))
        .onConflictDoUpdate({ target: [subjectTeachers.subjectId, subjectTeachers.classArmId], set: { staffId: teacher.id } });
      await auditAs(tx, actor, {
        action: "assignment.subject",
        summary: `Assigned ${teacher.fullName} to teach ${subject.name} in ${arms.map((a) => a.label).join(", ")}`,
        recordType: "staff",
        recordId: teacher.id,
        recordLabel: teacher.fullName,
        oldValue: previous.map((p) => ({ arm: arms.find((a) => a.id === p.classArmId)?.label, teacher: p.name })),
        newValue: { subject: subject.name, arms: arms.map((a) => a.label) },
      });
    },
    db,
  );
}

export async function removeSubjectAssignment(actor: Actor, assignmentId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ id: subjectTeachers.id, staffId: subjectTeachers.staffId, subject: subjects.name, teacher: staff.fullName, armId: subjectTeachers.classArmId })
        .from(subjectTeachers)
        .innerJoin(subjects, eq(subjects.id, subjectTeachers.subjectId))
        .innerJoin(staff, eq(staff.id, subjectTeachers.staffId))
        .where(eq(subjectTeachers.id, assignmentId));
      if (!row) throw new InputError("That assignment no longer exists.");
      const arm = (await armsWithClasses(tx)).find((a) => a.id === row.armId)?.label ?? "";
      await tx.delete(subjectTeachers).where(eq(subjectTeachers.id, assignmentId));
      await auditAs(tx, actor, {
        action: "assignment.subject_removed",
        summary: `${row.teacher} no longer teaches ${row.subject} in ${arm}`,
        recordType: "staff",
        recordId: row.staffId,
        recordLabel: row.teacher,
        oldValue: { subject: row.subject, arm },
      });
    },
    db,
  );
}
