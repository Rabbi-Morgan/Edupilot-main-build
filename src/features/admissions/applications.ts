// Applications for a place (plan S4, Figma A11): the registrar's direct entry, the pipeline,
// scheduling the entrance test, and the decision. "Admit" turns the application into a pupil
// and family (S3 records) in one transaction, so nothing is typed twice.
// Viewing needs "View applications"; every change needs "Manage admissions".
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { applications, classArms, classes, guardians, pupils, type ApplicationStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { cleanPupil, insertPupil } from "@/features/pupils/pupils";
import { armDisplayName } from "@/features/setup/arm-label";
import { parseDate, todayIso } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { cleanApplication, type ApplicationInput } from "./input";
import { nextApplicationReference } from "./reference";
import { isStatus, STATUSES, statusLabel } from "./statuses";

const nameOf = (a: { firstName: string; lastName: string }) => `${a.firstName} ${a.lastName}`;

// Same first and last name (any case) and date of birth: the S3 import's duplicate rule.
const samePupilAs = (a: { firstName: string; lastName: string; dateOfBirth: string }) =>
  and(
    eq(sql`lower(${pupils.firstName})`, a.firstName.toLowerCase()),
    eq(sql`lower(${pupils.lastName})`, a.lastName.toLowerCase()),
    eq(pupils.dateOfBirth, a.dateOfBirth),
  );

export type ApplicationListRow = {
  id: string;
  reference: string;
  name: string;
  className: string;
  status: ApplicationStatus;
  source: "office" | "online";
  createdAt: Date;
  testAt: Date | null;
  decidedAt: Date | null;
};

export async function listApplications(
  actor: Actor,
  filters: { status?: string; search?: string } = {},
  db: Db = getDb(),
) {
  assertCan(actor, "admissions.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const where: SQL[] = [];
      const search = filters.search?.trim();
      if (search) {
        const like = `%${search}%`;
        where.push(
          or(
            ilike(applications.firstName, like),
            ilike(applications.lastName, like),
            ilike(applications.reference, like),
            ilike(applications.guardianName, like),
            ilike(applications.guardianPhone, `%${search.replace(/\D/g, "") || search}%`),
          )!,
        );
      }
      const all = await tx
        .select({
          id: applications.id,
          reference: applications.reference,
          firstName: applications.firstName,
          lastName: applications.lastName,
          className: applications.className,
          status: applications.status,
          source: applications.source,
          createdAt: applications.createdAt,
          testAt: applications.testAt,
          decidedAt: applications.decidedAt,
        })
        .from(applications)
        .where(where.length ? and(...where) : undefined)
        .orderBy(desc(applications.createdAt));
      const rows: ApplicationListRow[] = all.map((a) => ({ ...a, name: `${a.firstName} ${a.lastName}` }));
      const counts = Object.fromEntries(STATUSES.map((s) => [s.key, rows.filter((r) => r.status === s.key).length])) as Record<
        ApplicationStatus,
        number
      >;
      const status = filters.status && isStatus(filters.status) ? filters.status : undefined;
      return { rows: status ? rows.filter((r) => r.status === status) : rows, counts, total: rows.length };
    },
    db,
  );
}

async function loadApplication(tx: TenantTx, applicationId: string) {
  // RLS: another school's application is simply not found.
  const [row] = await tx.select().from(applications).where(eq(applications.id, applicationId));
  if (!row) throw new InputError("That application no longer exists.");
  return row;
}

export async function getApplication(actor: Actor, applicationId: string, db: Db = getDb()) {
  assertCan(actor, "admissions.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select().from(applications).where(eq(applications.id, applicationId));
      if (!row) return null;
      // Arms to admit into: the class applied for first, then every other arm.
      const arms = await tx
        .select({ id: classArms.id, armName: classArms.name, classId: classes.id, className: classes.name })
        .from(classArms)
        .innerJoin(classes, eq(classes.id, classArms.classId))
        .orderBy(asc(classes.name), asc(classArms.name));
      const armChoices = arms
        .map((a) => ({ id: a.id, label: armDisplayName(a.className, a.armName), ownClass: a.classId === row.classId }))
        .sort((a, b) => Number(b.ownClass) - Number(a.ownClass) || a.label.localeCompare(b.label, "en", { numeric: true }));
      const [pupil] = row.pupilId
        ? await tx.select({ id: pupils.id, admissionNumber: pupils.admissionNumber }).from(pupils).where(eq(pupils.id, row.pupilId))
        : [];
      // Helps the registrar before admitting: is this child or family already known?
      const [samePupil] = await tx
        .select({ id: pupils.id, admissionNumber: pupils.admissionNumber })
        .from(pupils)
        .where(samePupilAs(row))
        .limit(1);
      const [knownGuardian] = await tx
        .select({ familyId: guardians.familyId })
        .from(guardians)
        .where(eq(guardians.phone, row.guardianPhone))
        .limit(1);
      return {
        ...row,
        armChoices,
        pupil: pupil ?? null,
        existingPupil: row.status === "admitted" ? null : (samePupil ?? null),
        joinsFamily: Boolean(knownGuardian),
      };
    },
    db,
  );
}

// Registrar direct entry (plan S4): the office types in an application for a family.
export async function createApplication(actor: Actor, input: ApplicationInput, db: Db = getDb()): Promise<{ id: string; reference: string }> {
  assertCan(actor, "admissions.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const clean = await cleanApplication(tx, input);
      const reference = await nextApplicationReference(tx);
      const [created] = await tx
        .insert(applications)
        .values({ schoolId: actor.schoolId, reference, source: "office", ...clean })
        .returning({ id: applications.id });
      await auditAs(tx, actor, {
        action: "application.created",
        summary: `Entered application ${reference} for ${nameOf(clean)} (${clean.className})`,
        recordType: "application",
        recordId: created.id,
        recordLabel: nameOf(clean),
        newValue: { reference, ...clean },
      });
      return { id: created.id, reference };
    },
    db,
  );
}

// Corrects the details on an application that is still open (e.g. a typo from the online form).
export async function updateApplication(actor: Actor, applicationId: string, input: ApplicationInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "admissions.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const current = await loadApplication(tx, applicationId);
      if (current.status === "admitted") throw new InputError("This child is already admitted. Change the pupil record instead.");
      const clean = await cleanApplication(tx, input);
      const changedOld: Record<string, unknown> = {};
      const changedNew: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(clean)) {
        const before = current[key as keyof typeof current];
        if ((before ?? null) !== (value ?? null)) {
          changedOld[key] = before;
          changedNew[key] = value;
        }
      }
      if (Object.keys(changedNew).length === 0) return;
      await tx.update(applications).set({ ...clean, updatedAt: new Date() }).where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.updated",
        summary: `Changed application ${current.reference} (${nameOf(clean)})`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(clean),
        oldValue: changedOld,
        newValue: changedNew,
      });
    },
    db,
  );
}

// "2026-12-14T10:00" from a datetime-local field. Read in the server's time zone, like every
// other date until the school time zone setting exists (docs/BACKLOG.md).
function parseDateTime(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match || !parseDate(match[1])) return null;
  const date = new Date(`${match[1]}T${match[2]}:${match[3]}:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function scheduleTest(actor: Actor, applicationId: string, when: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "admissions.manage");
  const testAt = parseDateTime(when);
  if (!testAt) throw new InputError("Choose the date and time of the test or interview.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const current = await loadApplication(tx, applicationId);
      if (current.status !== "received" && current.status !== "test_scheduled") {
        throw new InputError(`This application is ${statusLabel(current.status).toLowerCase()}. Reopen it first.`);
      }
      await tx.update(applications).set({ status: "test_scheduled", testAt, updatedAt: new Date() }).where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.test_scheduled",
        summary: `Scheduled the test for ${nameOf(current)} (${current.reference})`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(current),
        oldValue: { status: current.status, testAt: current.testAt },
        newValue: { status: "test_scheduled", testAt },
      });
    },
    db,
  );
}

// Test result (e.g. "78 of 100 · English and Mathematics") and interview notes.
export async function saveAssessment(
  actor: Actor,
  applicationId: string,
  input: { testResult: string; notes: string },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "admissions.manage");
  const testResult = input.testResult.trim().slice(0, 200);
  const notes = input.notes.trim().slice(0, 2000);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const current = await loadApplication(tx, applicationId);
      if (current.testResult === testResult && current.notes === notes) return;
      await tx.update(applications).set({ testResult, notes, updatedAt: new Date() }).where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.assessment_saved",
        summary: `Saved the test result and notes for ${nameOf(current)} (${current.reference})`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(current),
        oldValue: { testResult: current.testResult, notes: current.notes },
        newValue: { testResult, notes },
      });
    },
    db,
  );
}

// "Admit": creates the pupil and family from the application (S3 records) and marks it
// admitted, all in one transaction. A second Admit on the same application is refused.
export async function admitApplication(
  actor: Actor,
  applicationId: string,
  input: { classArmId: string; admissionDate: string },
  db: Db = getDb(),
): Promise<{ pupilId: string; admissionNumber: string }> {
  assertCan(actor, "admissions.manage");
  // An admitted child becomes a pupil record, so this is also pupil editing.
  assertCan(actor, "pupils.edit");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      // Lock the row: two people pressing Admit at once must not create two pupils.
      const [current] = await tx.select().from(applications).where(eq(applications.id, applicationId)).for("update");
      if (!current) throw new InputError("That application no longer exists.");
      if (current.status === "admitted") throw new InputError("This child is already admitted.");
      if (current.status === "declined") throw new InputError("This application was declined. Reopen it first.");

      const [duplicate] = await tx
        .select({ admissionNumber: pupils.admissionNumber })
        .from(pupils)
        .where(samePupilAs(current))
        .limit(1);
      if (duplicate) {
        throw new InputError(`${nameOf(current)} with the same date of birth is already a pupil (${duplicate.admissionNumber}).`);
      }

      const clean = cleanPupil({
        firstName: current.firstName,
        lastName: current.lastName,
        dateOfBirth: current.dateOfBirth,
        gender: current.gender,
        classArmId: input.classArmId,
        admissionDate: input.admissionDate || current.startDate || todayIso(),
        homeAddress: current.homeAddress,
      });
      const pupil = await insertPupil(
        tx,
        actor,
        clean,
        {
          fullName: current.guardianName,
          relationship: current.guardianRelationship,
          phone: current.guardianPhone,
          email: current.guardianEmail,
        },
        ` from application ${current.reference}`,
      );
      const now = new Date();
      await tx
        .update(applications)
        .set({ status: "admitted", pupilId: pupil.id, decidedAt: now, updatedAt: now })
        .where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.admitted",
        summary: `Admitted ${nameOf(current)} (${current.reference}) as ${pupil.admissionNumber}`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(current),
        oldValue: { status: current.status },
        newValue: { status: "admitted", pupilId: pupil.id, admissionNumber: pupil.admissionNumber },
      });
      return { pupilId: pupil.id, admissionNumber: pupil.admissionNumber };
    },
    db,
  );
}

export async function declineApplication(actor: Actor, applicationId: string, reason: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "admissions.manage");
  const declineReason = reason.trim().slice(0, 500);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const current = await loadApplication(tx, applicationId);
      if (current.status === "admitted") throw new InputError("This child is already admitted. Withdraw the pupil instead.");
      if (current.status === "declined") return;
      const now = new Date();
      await tx
        .update(applications)
        .set({ status: "declined", declineReason, decidedAt: now, updatedAt: now })
        .where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.declined",
        summary: `Declined ${nameOf(current)} (${current.reference})`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(current),
        oldValue: { status: current.status },
        newValue: { status: "declined", declineReason },
      });
    },
    db,
  );
}

// A declined application goes back to Received (e.g. declined by mistake, or a place opened up).
export async function reopenApplication(actor: Actor, applicationId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "admissions.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const current = await loadApplication(tx, applicationId);
      if (current.status !== "declined") throw new InputError("Only a declined application can be reopened.");
      await tx
        .update(applications)
        .set({ status: "received", decidedAt: null, updatedAt: new Date() })
        .where(eq(applications.id, applicationId));
      await auditAs(tx, actor, {
        action: "application.reopened",
        summary: `Reopened ${nameOf(current)} (${current.reference})`,
        recordType: "application",
        recordId: applicationId,
        recordLabel: nameOf(current),
        oldValue: { status: "declined", declineReason: current.declineReason },
        newValue: { status: "received" },
      });
    },
    db,
  );
}
