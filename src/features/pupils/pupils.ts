// Pupil records (Figma A05.1 directory, A05.2 profile, A05.4/A05.5 add and edit).
// Fields were confirmed by the owner in S3; see docs/sprints/S3/summary.md.
import { and, asc, count, desc, eq, gte, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, guardians, pupilSubjects, pupils, subjects, terms } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { isLevel } from "@/features/setup/levels";
import { parseDate, todayIso } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { cleanGuardian, familyForGuardian, type GuardianInput } from "./families";
import { admissionNumberIssuer } from "./school-id";
import { schoolIdKey } from "@/features/id-cards/rules";

export const PAGE_SIZE = 50;
export const PHOTO_MAX_BYTES = 200 * 1024;

export type PupilListRow = {
  id: string;
  name: string;
  gender: "female" | "male";
  dateOfBirth: string;
  className: string | null;
  admissionNumber: string;
  guardianName: string | null;
  guardianPhone: string | null;
  status: "new" | "active" | "withdrawn" | "graduated";
  hasPhoto: boolean;
};

export type PupilFilters = { search?: string; level?: string; newThisTerm?: boolean; page?: number };

// The day the open term began, or null. Pupils admitted since then show as "New".
async function newSince(tx: TenantTx): Promise<string | null> {
  const [open] = await tx.select({ opensOn: terms.opensOn }).from(terms).where(eq(terms.status, "open"));
  return open?.opensOn ?? null;
}

function displayStatus(status: string, admissionDate: string, since: string | null): PupilListRow["status"] {
  if (status === "withdrawn" || status === "graduated") return status;
  return since && admissionDate >= since ? "new" : "active";
}

export async function listPupils(actor: Actor, filters: PupilFilters = {}, db: Db = getDb()) {
  assertCan(actor, "pupils.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const since = await newSince(tx);
      const conditions: SQL[] = [];
      const search = filters.search?.trim();
      if (search) {
        const like = `%${search}%`;
        conditions.push(
          or(
            ilike(pupils.firstName, like),
            ilike(pupils.lastName, like),
            ilike(sql`${pupils.firstName} || ' ' || ${pupils.lastName}`, like),
            ilike(pupils.admissionNumber, like),
          )!,
        );
      }
      if (filters.level && isLevel(filters.level)) conditions.push(eq(classes.level, filters.level));
      if (filters.newThisTerm) {
        conditions.push(eq(pupils.status, "active"));
        // No open term: nobody counts as new.
        conditions.push(since ? gte(pupils.admissionDate, since) : sql`false`);
      }
      const where = conditions.length ? and(...conditions) : undefined;

      const [{ total }] = await tx
        .select({ total: count() })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(where);
      const page = Math.max(1, Math.min(filters.page ?? 1, Math.max(1, Math.ceil(total / PAGE_SIZE))));

      const rows = await tx
        .select({
          id: pupils.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          gender: pupils.gender,
          dateOfBirth: pupils.dateOfBirth,
          admissionNumber: pupils.admissionNumber,
          admissionDate: pupils.admissionDate,
          status: pupils.status,
          familyId: pupils.familyId,
          hasPhoto: sql<boolean>`${pupils.photo} is not null`,
          className: classes.name,
          armName: classArms.name,
        })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(where)
        .orderBy(asc(pupils.lastName), asc(pupils.firstName))
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE);

      const familyIds = [...new Set(rows.map((r) => r.familyId))];
      const contacts = familyIds.length
        ? await tx
            .select({ familyId: guardians.familyId, fullName: guardians.fullName, phone: guardians.phone })
            .from(guardians)
            .where(and(inArray(guardians.familyId, familyIds), eq(guardians.isPrimary, true)))
        : [];

      const [{ arms }] = await tx
        .select({ arms: sql<number>`count(distinct ${pupils.classArmId})::int` })
        .from(pupils)
        .where(eq(pupils.status, "active"));

      const list: PupilListRow[] = rows.map((r) => {
        const contact = contacts.find((c) => c.familyId === r.familyId);
        return {
          id: r.id,
          name: `${r.firstName} ${r.lastName}`,
          gender: r.gender,
          dateOfBirth: r.dateOfBirth,
          className: r.className && r.armName ? armDisplayName(r.className, r.armName) : null,
          admissionNumber: r.admissionNumber,
          guardianName: contact?.fullName ?? null,
          guardianPhone: contact?.phone ?? null,
          status: displayStatus(r.status, r.admissionDate, since),
          hasPhoto: r.hasPhoto,
        };
      });
      return { rows: list, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), armsInUse: arms };
    },
    db,
  );
}

// Classes as "Primary 5A" choices for forms, in school order.
export async function listArmChoices(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({ id: classArms.id, armName: classArms.name, className: classes.name, level: classes.level })
        .from(classArms)
        .innerJoin(classes, eq(classes.id, classArms.classId));
      const order = ["early_years", "primary", "junior_secondary", "senior_secondary"];
      return rows
        .map((r) => ({ id: r.id, label: armDisplayName(r.className, r.armName), level: r.level }))
        .sort(
          (a, b) =>
            order.indexOf(a.level) - order.indexOf(b.level) ||
            a.label.localeCompare(b.label, "en", { numeric: true, sensitivity: "base" }),
        );
    },
    db,
  );
}

export type PupilInput = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  classArmId: string;
  admissionDate: string;
  homeAddress: string;
};

export function cleanPupil(input: PupilInput) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) throw new InputError("Enter the pupil's first and last name.");
  const dateOfBirth = parseDate(input.dateOfBirth);
  if (!dateOfBirth) throw new InputError("Enter the date of birth.");
  if (dateOfBirth > todayIso()) throw new InputError("The date of birth cannot be in the future.");
  if (input.gender !== "female" && input.gender !== "male") throw new InputError("Choose the gender.");
  if (!input.classArmId) throw new InputError("Choose a class.");
  const admissionDate = input.admissionDate.trim() ? parseDate(input.admissionDate) : todayIso();
  if (!admissionDate) throw new InputError("Enter a valid admission date.");
  return {
    firstName,
    lastName,
    dateOfBirth,
    gender: input.gender as "female" | "male",
    classArmId: input.classArmId,
    admissionDate,
    homeAddress: input.homeAddress.trim(),
  };
}

async function levelOfArm(tx: TenantTx, classArmId: string): Promise<string> {
  const [arm] = await tx
    .select({ level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .where(eq(classArms.id, classArmId));
  if (!arm) throw new InputError("That class no longer exists.");
  return arm.level;
}

// Every subject of the level: the starting point for a new pupil or a pupil changing level.
async function giveLevelSubjects(tx: TenantTx, schoolId: string, pupilIds: string[], level: string) {
  if (pupilIds.length === 0) return;
  const levelSubjects = await tx.select({ id: subjects.id }).from(subjects).where(eq(subjects.level, level));
  if (levelSubjects.length === 0) return;
  await tx
    .insert(pupilSubjects)
    .values(pupilIds.flatMap((pupilId) => levelSubjects.map((s) => ({ schoolId, pupilId, subjectId: s.id }))))
    .onConflictDoNothing();
}
export { giveLevelSubjects };

export async function createPupil(
  actor: Actor,
  input: PupilInput & { guardian: GuardianInput },
  db: Db = getDb(),
): Promise<{ id: string; admissionNumber: string }> {
  assertCan(actor, "pupils.edit");
  const clean = cleanPupil(input);
  const guardian = cleanGuardian(input.guardian);
  return withSchool(actor.schoolId, (tx) => insertPupil(tx, actor, clean, guardian), db);
}

// Saves one pupil inside an open transaction: School ID, family (joins an existing one by
// guardian phone), the level's subjects and the audit record. Used by "Add pupil" and by
// S4's "Admit", so an admitted applicant becomes exactly the same kind of record.
// Callers check permissions first.
export async function insertPupil(
  tx: TenantTx,
  actor: Actor,
  clean: ReturnType<typeof cleanPupil>,
  guardian: GuardianInput,
  auditNote = "",
): Promise<{ id: string; admissionNumber: string }> {
  const level = await levelOfArm(tx, clean.classArmId);
  const issuer = await admissionNumberIssuer(tx);
  const admissionNumber = issuer.next(clean.admissionDate);
  const { familyId, created: newFamily } = await familyForGuardian(tx, actor.schoolId, guardian);
  const [pupil] = await tx
    .insert(pupils)
    .values({ schoolId: actor.schoolId, admissionNumber, familyId, ...clean })
    .returning({ id: pupils.id });
  await giveLevelSubjects(tx, actor.schoolId, [pupil.id], level);
  await auditAs(tx, actor, {
    action: "pupil.created",
    summary: `Added pupil ${clean.firstName} ${clean.lastName} (${admissionNumber})${newFamily ? "" : ", joined an existing family"}${auditNote}`,
    recordType: "pupil",
    recordId: pupil.id,
    recordLabel: `${clean.firstName} ${clean.lastName}`,
    newValue: { ...clean, admissionNumber, guardianPhone: guardian.phone },
  });
  return { id: pupil.id, admissionNumber };
}

export async function getPupil(actor: Actor, pupilId: string, db: Db = getDb()) {
  assertCan(actor, "pupils.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({
          pupil: pupils,
          className: classes.name,
          armName: classArms.name,
          level: classes.level,
        })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(eq(pupils.id, pupilId));
      if (!row) return null;
      const { photo, ...pupil } = row.pupil;
      const since = await newSince(tx);

      const familyGuardians = await tx
        .select()
        .from(guardians)
        .where(eq(guardians.familyId, pupil.familyId))
        .orderBy(desc(guardians.isPrimary), asc(guardians.createdAt));
      const siblingRows = await tx
        .select({ id: pupils.id, firstName: pupils.firstName, lastName: pupils.lastName, className: classes.name, armName: classArms.name })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(and(eq(pupils.familyId, pupil.familyId), sql`${pupils.id} <> ${pupilId}`, eq(pupils.status, "active")));
      const levelSubjects = row.level
        ? await tx.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.level, row.level)).orderBy(asc(subjects.name))
        : [];
      const taken = await tx.select({ subjectId: pupilSubjects.subjectId }).from(pupilSubjects).where(eq(pupilSubjects.pupilId, pupilId));

      return {
        ...pupil,
        hasPhoto: photo !== null,
        name: `${pupil.firstName} ${pupil.lastName}`,
        className: row.className && row.armName ? armDisplayName(row.className, row.armName) : null,
        level: row.level,
        displayStatus: displayStatus(pupil.status, pupil.admissionDate, since),
        guardians: familyGuardians,
        siblings: siblingRows.map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`,
          className: s.className && s.armName ? armDisplayName(s.className, s.armName) : null,
        })),
        subjects: levelSubjects.map((s) => ({ ...s, taken: taken.some((t) => t.subjectId === s.id) })),
      };
    },
    db,
  );
}

export async function updatePupil(actor: Actor, pupilId: string, input: PupilInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  const clean = cleanPupil(input);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select().from(pupils).where(eq(pupils.id, pupilId));
      if (!current) throw new InputError("That pupil no longer exists.");
      const newLevel = await levelOfArm(tx, clean.classArmId);
      const oldLevel = current.classArmId ? await levelOfArm(tx, current.classArmId).catch(() => null) : null;

      const before: Record<string, unknown> = current;
      const oldValue: Record<string, unknown> = {};
      const newValue: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(clean)) {
        if (before[key] !== value) {
          oldValue[key] = before[key];
          newValue[key] = value;
        }
      }
      if (Object.keys(newValue).length === 0) return;

      await tx.update(pupils).set({ ...clean, updatedAt: new Date() }).where(eq(pupils.id, pupilId));
      // A new level means a new set of subjects.
      if (newLevel !== oldLevel) {
        await tx.delete(pupilSubjects).where(eq(pupilSubjects.pupilId, pupilId));
        await giveLevelSubjects(tx, actor.schoolId, [pupilId], newLevel);
      }
      await auditAs(tx, actor, {
        action: "pupil.updated",
        summary: `Changed ${clean.firstName} ${clean.lastName}: ${Object.keys(newValue).join(", ")}`,
        recordType: "pupil",
        recordId: pupilId,
        recordLabel: `${clean.firstName} ${clean.lastName}`,
        oldValue,
        newValue,
      });
    },
    db,
  );
}

export async function setPupilStatus(actor: Actor, pupilId: string, status: "active" | "withdrawn", db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select({ status: pupils.status, firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, pupilId));
      if (!current) throw new InputError("That pupil no longer exists.");
      if (current.status === status) return;
      await tx.update(pupils).set({ status, updatedAt: new Date() }).where(eq(pupils.id, pupilId));
      const name = `${current.firstName} ${current.lastName}`;
      await auditAs(tx, actor, {
        action: status === "withdrawn" ? "pupil.withdrawn" : "pupil.reinstated",
        summary: status === "withdrawn" ? `Withdrew ${name}` : `Reinstated ${name}`,
        recordType: "pupil",
        recordId: pupilId,
        recordLabel: name,
        oldValue: { status: current.status },
        newValue: { status },
      });
    },
    db,
  );
}

// Electives: which of the level's subjects this pupil takes.
export async function setPupilSubjects(actor: Actor, pupilId: string, subjectIds: string[], db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select({ classArmId: pupils.classArmId, firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, pupilId));
      if (!current) throw new InputError("That pupil no longer exists.");
      if (!current.classArmId) throw new InputError("Put the pupil in a class first.");
      const level = await levelOfArm(tx, current.classArmId);
      const allowed = await tx.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.level, level));
      const wanted = [...new Set(subjectIds)];
      if (wanted.some((id) => !allowed.some((s) => s.id === id))) throw new InputError("Pick subjects of the pupil's level only.");
      const before = await tx.select({ subjectId: pupilSubjects.subjectId }).from(pupilSubjects).where(eq(pupilSubjects.pupilId, pupilId));

      await tx.delete(pupilSubjects).where(eq(pupilSubjects.pupilId, pupilId));
      if (wanted.length) {
        await tx.insert(pupilSubjects).values(wanted.map((subjectId) => ({ schoolId: actor.schoolId, pupilId, subjectId })));
      }
      const names = (ids: string[]) => allowed.filter((s) => ids.includes(s.id)).map((s) => s.name).sort();
      await auditAs(tx, actor, {
        action: "pupil.subjects_changed",
        summary: `Changed the subjects of ${current.firstName} ${current.lastName}`,
        recordType: "pupil",
        recordId: pupilId,
        recordLabel: `${current.firstName} ${current.lastName}`,
        oldValue: names(before.map((b) => b.subjectId)),
        newValue: names(wanted),
      });
    },
    db,
  );
}

// Works out the photo type from its first bytes (the browser sends a JPEG it made itself,
// but the server never trusts that).
export function detectPhotoType(bytes: Buffer): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function setPupilPhoto(actor: Actor, pupilId: string, bytes: Buffer | null, db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  if (bytes) {
    if (bytes.length > PHOTO_MAX_BYTES) throw new InputError("The photo is too large. Choose another or crop it smaller.");
    if (!detectPhotoType(bytes)) throw new InputError("The photo must be a JPG or PNG.");
  }
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select({ firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, pupilId));
      if (!current) throw new InputError("That pupil no longer exists.");
      await tx.update(pupils).set({ photo: bytes, photoUpdatedAt: new Date() }).where(eq(pupils.id, pupilId));
      await auditAs(tx, actor, {
        action: bytes ? "pupil.photo_changed" : "pupil.photo_removed",
        summary: `${bytes ? "Changed" : "Removed"} the photo of ${current.firstName} ${current.lastName}`,
        recordType: "pupil",
        recordId: pupilId,
        recordLabel: `${current.firstName} ${current.lastName}`,
      });
    },
    db,
  );
}

// S21 bulk photos (Pupils → Import): the file is named by the pupil's School ID, with any
// separators ("WIS-2022-0412.jpg" is WIS/2022/0412). Returns the pupil's name for the list.
export async function setPupilPhotoByFileName(actor: Actor, fileName: string, bytes: Buffer, db: Db = getDb()): Promise<string> {
  assertCan(actor, "pupils.edit");
  const key = schoolIdKey(fileName);
  if (!key) throw new InputError("Name the photo by the pupil's School ID, e.g. WIS-2022-0412.jpg.");
  const matches = await withSchool(
    actor.schoolId,
    (tx) =>
      tx
        .select({ id: pupils.id, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(pupils)
        .where(sql`upper(regexp_replace(${pupils.admissionNumber}, '[^A-Za-z0-9]', '', 'g')) = ${key}`),
    db,
  );
  if (matches.length === 0) throw new InputError(`No pupil has the School ID in “${fileName}”.`);
  if (matches.length > 1) throw new InputError(`“${fileName}” matches more than one pupil. Add this photo on the pupil's record.`);
  await setPupilPhoto(actor, matches[0].id, bytes, db);
  return `${matches[0].firstName} ${matches[0].lastName}`;
}

export async function getPupilPhoto(actor: Actor, pupilId: string, db: Db = getDb()) {
  assertCan(actor, "pupils.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select({ photo: pupils.photo }).from(pupils).where(eq(pupils.id, pupilId));
      return row?.photo ? { bytes: row.photo, type: detectPhotoType(row.photo) ?? "image/jpeg" } : null;
    },
    db,
  );
}

// Pupils per arm, for the Classes page (S2 gap #31) and the session card.
export async function pupilCountsByArm(schoolId: string, db: Db = getDb()) {
  return withSchool(
    schoolId,
    async (tx) => {
      const rows = await tx
        .select({ armId: pupils.classArmId, n: count() })
        .from(pupils)
        .where(eq(pupils.status, "active"))
        .groupBy(pupils.classArmId);
      return new Map(rows.filter((r) => r.armId).map((r) => [r.armId as string, r.n]));
    },
    db,
  );
}


// The School ID the next pupil admitted today would get (shown greyed out on Add pupil).
// Only a preview: the real number is handed out under a lock when the pupil is saved.
export async function previewNextSchoolId(actor: Actor, db: Db = getDb()): Promise<string> {
  assertCan(actor, "pupils.edit");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const issuer = await admissionNumberIssuer(tx);
      return issuer.next(todayIso());
    },
    db,
  );
}
