// The parent's own things (role matrix A09 "Profile and notifications"): their phone and email,
// their children's teachers, the photo, receipts and the bank reference they enter.
import { and, eq, inArray, ne, notInArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { armClassTeachers, guardians, invoices, payments, pupils, schoolProfiles, staff, subjectTeachers, subjects, users } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { insertClaim, type RecordInput } from "@/features/fees/payments";
import { loadReceipt, type Receipt } from "@/features/fees/receipt";
import { normaliseEmail, isValidEmail } from "@/features/auth/identifiers";
import { deliverDue, enqueue, type NewMessage } from "@/features/notices/queue";
import type { Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { formatPhone, isValidPhone, normalizePhone } from "@/lib/phone";
import { busesOf, type PupilBus } from "@/features/transport/overview";
import { myChildren, NotYourChildError, requireMyChild, type Child } from "./children";

// --- Bank reference (brief 14.2: "the parent enters the bank reference") -------------------

export type ClaimInput = RecordInput & { childId: string };

// Same rules as the office's "Record payment" (S9): unique reference, no future date, no more
// than is left to pay. The Accountant or Director then confirms it as before.
export async function claimPayment(actor: Actor, input: ClaimInput, now = new Date(), db: Db = getDb()): Promise<string> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const child = await requireMyChild(tx, actor, input.childId);
      const [invoice] = await tx.select({ pupilId: invoices.pupilId }).from(invoices).where(eq(invoices.id, input.invoiceId));
      if (!invoice || invoice.pupilId !== child.id) throw new NotYourChildError();
      return insertClaim(tx, actor, input, now);
    },
    db,
  );
}

// A receipt, only if the payment is for one of the parent's children.
export async function getMyReceipt(actor: Actor, paymentId: string, now = new Date(), db: Db = getDb()): Promise<Receipt> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children } = await myChildren(tx, actor);
      const [row] = await tx
        .select({ pupilId: invoices.pupilId })
        .from(payments)
        .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
        .where(eq(payments.id, paymentId));
      if (!row || !children.some((c) => c.id === row.pupilId)) throw new NotYourChildError();
      return loadReceipt(tx, paymentId, now);
    },
    db,
  );
}

export async function getChildPhoto(actor: Actor, childId: string, db: Db = getDb()): Promise<Buffer | null> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const child = await requireMyChild(tx, actor, childId);
      const [row] = await tx.select({ photo: pupils.photo }).from(pupils).where(eq(pupils.id, child.id));
      return row?.photo ?? null;
    },
    db,
  );
}

// --- Profile ----------------------------------------------------------------------------

export type ChildTeachers = { child: Child; classTeacher: string; subjects: { subject: string; teacher: string }[]; bus: PupilBus | null };

// Names only (brief section 7: "no teacher personal phone or email is shown").
async function teachersOf(tx: TenantTx, children: Child[]): Promise<ChildTeachers[]> {
  const armIds = children.map((c) => c.armId).filter((a): a is string => Boolean(a));
  const classTeachers = armIds.length
    ? await tx
        .select({ armId: armClassTeachers.classArmId, name: staff.fullName })
        .from(armClassTeachers)
        .innerJoin(staff, eq(staff.id, armClassTeachers.staffId))
        .where(inArray(armClassTeachers.classArmId, armIds))
    : [];
  const subjectRows = armIds.length
    ? await tx
        .select({ armId: subjectTeachers.classArmId, subject: subjects.name, name: staff.fullName })
        .from(subjectTeachers)
        .innerJoin(staff, eq(staff.id, subjectTeachers.staffId))
        .innerJoin(subjects, eq(subjects.id, subjectTeachers.subjectId))
        .where(inArray(subjectTeachers.classArmId, armIds))
        .orderBy(subjects.name)
    : [];
  // S12: route, zone and stop of each child on a school bus (brief 11: "bus route and zone").
  const buses = await busesOf(tx, children.map((c) => c.id));
  return children.map((child) => ({
    child,
    bus: buses.get(child.id) ?? null,
    classTeacher: classTeachers.find((t) => t.armId === child.armId)?.name ?? "",
    subjects: subjectRows.filter((s) => s.armId === child.armId).map((s) => ({ subject: s.subject, teacher: s.name })),
  }));
}

export type ParentProfile = {
  name: string;
  email: string;
  // The phone on the guardian record(s) with this email; the absence messages go there.
  phone: string;
  children: ChildTeachers[];
};

async function myGuardianRows(tx: TenantTx, email: string) {
  return tx
    .select()
    .from(guardians)
    .where(sql`lower(${guardians.email}) = ${email.toLowerCase()}`)
    .orderBy(guardians.createdAt);
}

export async function getParentProfile(actor: Actor, db: Db = getDb()): Promise<ParentProfile> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { children } = await myChildren(tx, actor);
      const rows = await myGuardianRows(tx, actor.email);
      return { name: actor.fullName, email: actor.email, phone: rows[0] ? formatPhone(rows[0].phone) : "", children: await teachersOf(tx, children) };
    },
    db,
  );
}

// Brief 15.2: "Parents can change their own phone and email. Each change is audited and the
// office is notified, because the phone is the destination of absence messages." The old email
// address is told too (owner's choice), so a stolen session cannot quietly move the account.
export async function updateMyContact(actor: Actor, input: { phone: string; email: string }, now = new Date(), db: Db = getDb()): Promise<{ changed: boolean }> {
  const phone = normalizePhone(input.phone);
  if (!isValidPhone(phone)) throw new InputError("Enter a phone number with 10 to 14 digits, e.g. 0803 555 0142.");
  const email = normaliseEmail(input.email);
  if (!isValidEmail(email)) throw new InputError("Enter a valid email address.");

  const result = await withSchool(
    actor.schoolId,
    async (tx) => {
      const { children } = await myChildren(tx, actor);
      const rows = await myGuardianRows(tx, actor.email);
      if (rows.length === 0 || children.length === 0) throw new InputError("Your details are not on the school's records. Please contact the school office.");
      const oldPhone = rows[0].phone;
      const oldEmail = actor.email;
      if (oldPhone === phone && oldEmail === email && rows.every((r) => r.phone === phone)) return { changed: false, oldEmail, oldPhone };

      const familyIds = rows.map((r) => r.familyId);
      // Phone numbers group siblings into families (S3), so one in another family is refused.
      const [clash] = await tx
        .select({ id: guardians.id })
        .from(guardians)
        .where(and(eq(guardians.phone, phone), notInArray(guardians.familyId, familyIds)));
      if (clash) throw new InputError("That phone number belongs to another family on the school's records. Please contact the school office.");
      if (email !== oldEmail) {
        const [taken] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.email, email), ne(users.id, actor.userId)));
        if (taken) throw new InputError("That email address already has an account at the school. Please contact the school office.");
        await tx.update(users).set({ email }).where(eq(users.id, actor.userId));
      }
      await tx
        .update(guardians)
        .set({ phone, email })
        .where(
          inArray(
            guardians.id,
            rows.map((r) => r.id),
          ),
        );
      await auditAs(tx, actor, {
        action: "guardian.contact_changed",
        summary: `${actor.fullName} changed their own contact details`,
        recordType: "guardian",
        recordId: rows[0].id,
        recordLabel: rows[0].fullName,
        oldValue: { phone: oldPhone, email: oldEmail },
        newValue: { phone, email },
      });

      const [profile] = await tx.select({ email: schoolProfiles.email }).from(schoolProfiles);
      const names = children.map((c) => c.name).join(", ");
      const lines = [
        `${actor.fullName} (parent of ${names}) changed their contact details in the parent portal.`,
        `Phone: ${formatPhone(oldPhone)} → ${formatPhone(phone)}`,
        `Email: ${oldEmail} → ${email}`,
        "Absence messages and notices now go to the new details. If this was not expected, contact the parent.",
      ];
      const notes: NewMessage[] = [];
      if (profile?.email) {
        notes.push({ type: "contact_changed", channel: "email", recipient: profile.email, recipientName: "School office", subject: `Contact details changed: ${actor.fullName}`, body: lines.join("\n"), createdBy: actor.userId });
      }
      if (email !== oldEmail) {
        notes.push({
          type: "contact_changed",
          channel: "email",
          recipient: oldEmail,
          recipientName: actor.fullName,
          subject: `Your email for ${actor.schoolName} was changed`,
          body: [`Your email address for the ${actor.schoolName} parent portal was changed to ${email}.`, "If you did not do this, contact the school office straight away."].join("\n"),
          createdBy: actor.userId,
        });
      }
      await enqueue(tx, actor.schoolId, notes);
      return { changed: true, oldEmail, oldPhone };
    },
    db,
  );
  if (result.changed) {
    // Sent now rather than at the next tick; a failure is retried by the tick (S10).
    await deliverDue(actor.schoolId, now, db).catch((error) => console.error("Contact change emails:", error));
  }
  return { changed: result.changed };
}
