// Classes with arms (Primary 5 → 5A, 5B) and subjects per level (Figma A03.3).
// An arm that still has pupils, or a subject that still has a teacher, cannot be removed.
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, pupils, subjects, subjectTeachers } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isLevel, LEVELS, levelLabel } from "./levels";
import { auditSetup, SetupInputError } from "./shared";

export type ClassRow = { id: string; name: string; level: string; arms: { id: string; name: string }[] };
export type SubjectRow = { id: string; name: string; level: string };

const levelOrder = (level: string) => LEVELS.findIndex((l) => l.key === level);
// "Primary 2" before "Primary 10".
const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });

export async function listClasses(actor: Actor, db: Db = getDb()): Promise<ClassRow[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx.select().from(classes);
      const arms = await tx.select().from(classArms).orderBy(asc(classArms.name));
      return rows
        .map((c) => ({
          id: c.id,
          name: c.name,
          level: c.level,
          arms: arms.filter((a) => a.classId === c.id).map((a) => ({ id: a.id, name: a.name })).sort(byName),
        }))
        .sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || byName(a, b));
    },
    db,
  );
}

// "A, B" or "Science, Arts" → ["A", "B"]. Duplicates (any case) are dropped.
export function parseArms(text: string): string[] {
  const seen = new Set<string>();
  const arms: string[] = [];
  for (const part of text.split(",")) {
    const name = part.trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      arms.push(name);
    }
  }
  return arms;
}

export type ClassInput = { name: string; level: string; arms: string[] };

function validateClass(input: ClassInput): ClassInput {
  const name = input.name.trim();
  if (!name) throw new SetupInputError("Enter the class name, e.g. Primary 5.");
  if (!isLevel(input.level)) throw new SetupInputError("Choose the level.");
  const arms = input.arms.map((a) => a.trim()).filter(Boolean);
  if (arms.length === 0) {
    throw new SetupInputError("Add at least one arm. A class that is not split has one arm, e.g. A.");
  }
  if (arms.some((a) => a.length > 20)) throw new SetupInputError("Arm names should be short, e.g. A or Science.");
  return { name, level: input.level, arms };
}

export async function createClass(actor: Actor, input: ClassInput, db: Db = getDb()): Promise<{ id: string }> {
  assertCan(actor, "school.manage");
  const clean = validateClass(input);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [same] = await tx.select({ id: classes.id }).from(classes).where(eq(classes.name, clean.name));
      if (same) throw new SetupInputError(`There is already a class called ${clean.name}.`);

      const [created] = await tx
        .insert(classes)
        .values({ schoolId: actor.schoolId, name: clean.name, level: clean.level })
        .returning({ id: classes.id });
      await tx
        .insert(classArms)
        .values(clean.arms.map((name) => ({ schoolId: actor.schoolId, classId: created.id, name })));
      await auditSetup(tx, actor, {
        action: "class.created",
        summary: `Added ${clean.name} (${levelLabel(clean.level)}) with arms ${clean.arms.join(", ")}`,
        recordType: "class",
        recordId: created.id,
        recordLabel: clean.name,
        newValue: clean,
      });
      return created;
    },
    db,
  );
}

export async function updateClass(
  actor: Actor,
  classId: string,
  input: ClassInput,
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "school.manage");
  const clean = validateClass(input);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      // RLS: another school's class id finds nothing.
      const [current] = await tx.select().from(classes).where(eq(classes.id, classId));
      if (!current) throw new SetupInputError("That class no longer exists.");
      const [clash] = await tx.select({ id: classes.id }).from(classes).where(eq(classes.name, clean.name));
      if (clash && clash.id !== classId) throw new SetupInputError(`There is already a class called ${clean.name}.`);

      const arms = await tx.select().from(classArms).where(eq(classArms.classId, classId));
      const keep = new Set(clean.arms.map((a) => a.toLowerCase()));
      const removed = arms.filter((a) => !keep.has(a.name.toLowerCase()));
      const existing = new Set(arms.map((a) => a.name.toLowerCase()));
      const added = clean.arms.filter((a) => !existing.has(a.toLowerCase()));

      await tx.update(classes).set({ name: clean.name, level: clean.level }).where(eq(classes.id, classId));
      // Pupils would silently lose their class. Withdrawn and graduated pupils do not count: their
      // class is only history, and the database clears it.
      if (removed.length) {
        const [inUse] = await tx
          .select({ armId: pupils.classArmId })
          .from(pupils)
          .where(and(inArray(pupils.classArmId, removed.map((a) => a.id)), eq(pupils.status, "active")))
          .limit(1);
        if (inUse) {
          const arm = removed.find((a) => a.id === inUse.armId)!;
          throw new SetupInputError(`Arm ${arm.name} still has pupils. Move them to another class first.`);
        }
      }
      if (removed.length) await tx.delete(classArms).where(inArray(classArms.id, removed.map((a) => a.id)));
      if (added.length) {
        await tx.insert(classArms).values(added.map((name) => ({ schoolId: actor.schoolId, classId, name })));
      }

      await auditSetup(tx, actor, {
        action: "class.updated",
        summary: `Changed ${clean.name}`,
        recordType: "class",
        recordId: classId,
        recordLabel: clean.name,
        oldValue: { name: current.name, level: current.level, arms: arms.map((a) => a.name).sort() },
        newValue: { name: clean.name, level: clean.level, arms: [...clean.arms].sort() },
      });
    },
    db,
  );
}

export async function listSubjects(actor: Actor, db: Db = getDb()): Promise<SubjectRow[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx.select({ id: subjects.id, name: subjects.name, level: subjects.level }).from(subjects);
      return rows.sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || byName(a, b));
    },
    db,
  );
}

export async function addSubject(
  actor: Actor,
  input: { name: string; level: string },
  db: Db = getDb(),
): Promise<{ id: string }> {
  assertCan(actor, "school.manage");
  const name = input.name.trim();
  if (!name) throw new SetupInputError("Enter the subject name.");
  if (!isLevel(input.level)) throw new SetupInputError("Choose the level.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const same = await tx
        .select({ name: subjects.name })
        .from(subjects)
        .where(eq(subjects.level, input.level));
      if (same.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
        throw new SetupInputError(`${levelLabel(input.level)} already has ${name}.`);
      }
      const [created] = await tx
        .insert(subjects)
        .values({ schoolId: actor.schoolId, name, level: input.level })
        .returning({ id: subjects.id });
      await auditSetup(tx, actor, {
        action: "subject.added",
        summary: `Added ${name} to ${levelLabel(input.level)}`,
        recordType: "subject",
        recordId: created.id,
        recordLabel: name,
        newValue: { name, level: input.level },
      });
      return created;
    },
    db,
  );
}

export async function removeSubject(actor: Actor, subjectId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [subject] = await tx.select().from(subjects).where(eq(subjects.id, subjectId));
      if (!subject) throw new SetupInputError("That subject no longer exists.");
      // Teachers would silently lose the assignment. From S7, scores must also block this.
      const [taught] = await tx
        .select({ id: subjectTeachers.id })
        .from(subjectTeachers)
        .where(eq(subjectTeachers.subjectId, subjectId))
        .limit(1);
      if (taught) throw new SetupInputError(`${subject.name} has a teacher. Remove the teacher assignment first.`);
      await tx.delete(subjects).where(eq(subjects.id, subjectId));
      await auditSetup(tx, actor, {
        action: "subject.removed",
        summary: `Removed ${subject.name} from ${levelLabel(subject.level)}`,
        recordType: "subject",
        recordId: subjectId,
        recordLabel: subject.name,
        oldValue: { name: subject.name, level: subject.level },
      });
    },
    db,
  );
}
