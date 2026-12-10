// Families and guardians. Children are put in one family by their primary guardian's phone
// number: three siblings whose forms give the same number share one family and one gate QR.
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, families, guardians, pupils } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { deliverDue, enqueue } from "@/features/notices/queue";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";

export type GuardianInput = { fullName: string; relationship: string; phone: string; email: string };

export function newQrToken(): string {
  return randomBytes(16).toString("base64url");
}

// What the family QR code holds. "FAMILY:" tells the S6 gate scanner it is a family card,
// not a pupil's School ID (which has slashes, e.g. WIS/2022/0412).
export function familyQrPayload(qrToken: string): string {
  return `FAMILY:${qrToken}`;
}

// QR code as an SVG string, drawn with the page's text colour so it prints in black.
export function qrSvg(payload: string): Promise<string> {
  return QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}

export function cleanGuardian(input: GuardianInput): GuardianInput {
  const fullName = input.fullName.trim();
  const phone = normalizePhone(input.phone);
  const email = input.email.trim();
  if (!fullName) throw new InputError("Enter the guardian's name.");
  if (!isValidPhone(phone)) throw new InputError("Enter the guardian's phone number, e.g. 0803 555 0142.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid guardian email, or leave it empty.");
  return { fullName, relationship: input.relationship.trim(), phone, email };
}

// "Mrs Adaeze Okafor" → "Okafor family".
export function familyNameFor(guardianName: string): string {
  const words = guardianName.trim().split(/\s+/);
  return `${words[words.length - 1] || "New"} family`;
}

// Finds the family of a guardian with this phone number, or makes a new family with this
// guardian as its primary contact.
export async function familyForGuardian(
  tx: TenantTx,
  schoolId: string,
  guardian: GuardianInput,
): Promise<{ familyId: string; created: boolean }> {
  const [existing] = await tx
    .select({ familyId: guardians.familyId })
    .from(guardians)
    .where(eq(guardians.phone, guardian.phone))
    .limit(1);
  if (existing) return { familyId: existing.familyId, created: false };

  const [family] = await tx
    .insert(families)
    .values({ schoolId, name: familyNameFor(guardian.fullName), qrToken: newQrToken() })
    .returning({ id: families.id });
  await tx.insert(guardians).values({ schoolId, familyId: family.id, ...guardian, isPrimary: true });
  return { familyId: family.id, created: true };
}

export type FamilyRow = {
  id: string;
  name: string;
  qrToken: string;
  guardians: { id: string; fullName: string; relationship: string; phone: string; email: string; isPrimary: boolean }[];
  children: { id: string; name: string; className: string | null; admissionNumber: string }[];
};

// Families with their guardians and children (Families and QR page). `familyIds` narrows it.
export async function listFamilies(actor: Actor, options: { search?: string; familyIds?: string[] } = {}, db: Db = getDb()): Promise<FamilyRow[]> {
  assertCan(actor, "pupils.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const familyRows = await tx
        .select()
        .from(families)
        .where(options.familyIds ? inArray(families.id, options.familyIds.length ? options.familyIds : ["00000000-0000-0000-0000-000000000000"]) : undefined)
        .orderBy(asc(families.name));
      const guardianRows = await tx.select().from(guardians).orderBy(asc(guardians.createdAt));
      const childRows = await tx
        .select({
          id: pupils.id,
          familyId: pupils.familyId,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          admissionNumber: pupils.admissionNumber,
          status: pupils.status,
          className: classes.name,
          armName: classArms.name,
        })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        // Withdrawn and graduated (S14) pupils have left.
        .where(eq(pupils.status, "active"));

      const search = options.search?.trim().toLowerCase();
      return familyRows
        .map((f) => ({
          id: f.id,
          name: f.name,
          qrToken: f.qrToken,
          guardians: guardianRows
            .filter((g) => g.familyId === f.id)
            .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
            .map((g) => ({ id: g.id, fullName: g.fullName, relationship: g.relationship, phone: g.phone, email: g.email, isPrimary: g.isPrimary })),
          children: childRows
            .filter((c) => c.familyId === f.id)
            .map((c) => ({
              id: c.id,
              name: `${c.firstName} ${c.lastName}`,
              className: c.className && c.armName ? armDisplayName(c.className, c.armName) : null,
              admissionNumber: c.admissionNumber,
            })),
        }))
        .filter(
          (f) =>
            !search ||
            f.name.toLowerCase().includes(search) ||
            f.guardians.some((g) => g.fullName.toLowerCase().includes(search) || g.phone.includes(search.replace(/\s/g, ""))) ||
            f.children.some((c) => c.name.toLowerCase().includes(search)),
        );
    },
    db,
  );
}

async function loadFamily(tx: TenantTx, familyId: string) {
  const [family] = await tx.select().from(families).where(eq(families.id, familyId));
  // RLS hides other schools' families, so a foreign id is "not found".
  if (!family) throw new InputError("That family no longer exists.");
  return family;
}

export async function addGuardian(actor: Actor, familyId: string, input: GuardianInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  const clean = cleanGuardian(input);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const family = await loadFamily(tx, familyId);
      const [clash] = await tx
        .select({ familyId: guardians.familyId })
        .from(guardians)
        .where(eq(guardians.phone, clean.phone));
      if (clash && clash.familyId !== familyId) {
        throw new InputError("That phone number already belongs to a guardian in another family.");
      }
      const [created] = await tx
        .insert(guardians)
        .values({ schoolId: actor.schoolId, familyId, ...clean, isPrimary: false })
        .returning({ id: guardians.id });
      await auditAs(tx, actor, {
        action: "guardian.added",
        summary: `Added ${clean.fullName} to the ${family.name}`,
        recordType: "guardian",
        recordId: created.id,
        recordLabel: clean.fullName,
        newValue: clean,
      });
    },
    db,
  );
}

export async function updateGuardian(
  actor: Actor,
  guardianId: string,
  input: GuardianInput & { isPrimary: boolean },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "pupils.edit");
  const clean = cleanGuardian(input);
  let notifyOld = false;
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select().from(guardians).where(eq(guardians.id, guardianId));
      if (!current) throw new InputError("That guardian no longer exists.");
      const [clash] = await tx
        .select({ id: guardians.id, familyId: guardians.familyId })
        .from(guardians)
        .where(and(eq(guardians.phone, clean.phone), ne(guardians.id, guardianId)));
      if (clash && clash.familyId !== current.familyId) {
        throw new InputError("That phone number already belongs to a guardian in another family.");
      }
      // Exactly one primary contact per family: making this one primary unsets the others,
      // and the current primary cannot simply be unset.
      const isPrimary = input.isPrimary || current.isPrimary;
      if (input.isPrimary && !current.isPrimary) {
        await tx.update(guardians).set({ isPrimary: false }).where(eq(guardians.familyId, current.familyId));
      }
      await tx.update(guardians).set({ ...clean, isPrimary }).where(eq(guardians.id, guardianId));
      await auditAs(tx, actor, {
        action: "guardian.updated",
        summary: `Changed guardian ${clean.fullName}`,
        recordType: "guardian",
        recordId: guardianId,
        recordLabel: clean.fullName,
        oldValue: { fullName: current.fullName, relationship: current.relationship, phone: current.phone, email: current.email, isPrimary: current.isPrimary },
        newValue: { ...clean, isPrimary },
      });
      // S11: the parent portal follows the guardian's email, so a new email moves portal access.
      // The old address is told (brief 15.2 "lost access": "the old email notified").
      if (current.email && current.email.toLowerCase() !== clean.email.toLowerCase()) {
        await enqueue(tx, actor.schoolId, [
          {
            type: "contact_changed",
            channel: "email",
            recipient: current.email,
            recipientName: current.fullName,
            guardianId,
            subject: `Your email for ${actor.schoolName} was changed`,
            body: [
              `The school changed the email address on your record to ${clean.email || "none"}.`,
              "Parent portal sign-in now uses the new address. If you did not ask for this, contact the school office.",
            ].join("\n"),
            createdBy: actor.userId,
          },
        ]);
        notifyOld = true;
      }
    },
    db,
  );
  if (notifyOld) await deliverDue(actor.schoolId, new Date(), db).catch((error) => console.error("Guardian email change:", error));
}

export async function removeGuardian(actor: Actor, guardianId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "pupils.edit");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select().from(guardians).where(eq(guardians.id, guardianId));
      if (!current) throw new InputError("That guardian no longer exists.");
      const others = await tx
        .select({ id: guardians.id })
        .from(guardians)
        .where(and(eq(guardians.familyId, current.familyId), ne(guardians.id, guardianId)));
      // A family always needs someone to contact.
      if (others.length === 0) throw new InputError("A family needs at least one guardian. Add another one first.");
      await tx.delete(guardians).where(eq(guardians.id, guardianId));
      if (current.isPrimary) await tx.update(guardians).set({ isPrimary: true }).where(eq(guardians.id, others[0].id));
      await auditAs(tx, actor, {
        action: "guardian.removed",
        summary: `Removed guardian ${current.fullName}`,
        recordType: "guardian",
        recordId: guardianId,
        recordLabel: current.fullName,
        oldValue: { fullName: current.fullName, phone: current.phone, familyId: current.familyId },
      });
    },
    db,
  );
}
