// Which children a signed-in parent may see (brief 15.2, role matrix A09). The one rule:
// a parent sees a pupil only if a guardian of that pupil's family has the parent's sign-in
// email. Siblings in one family, or in two families with the same guardian email, all show
// up together (child switcher). Every portal page starts here; a pupil who is not theirs is
// "not found", never "forbidden" (brief section 18: broken object-level authorisation).
import { and, eq, inArray, sql } from "drizzle-orm";
import { classArms, classes, guardians, pupils } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { assertCan, can, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";

export type Child = {
  id: string;
  firstName: string;
  name: string;
  admissionNumber: string;
  familyId: string;
  armId: string | null;
  className: string;
  level: string | null;
  photoVersion: number | null;
};

export function mayUsePortal(actor: Actor): boolean {
  return can(actor, "portal.view");
}

// Someone whose only group is Parent: they get the portal menu instead of the staff one.
export function isParentOnly(actor: Actor): boolean {
  return mayUsePortal(actor) && actor.groups.every((g) => g.key === "parent");
}

// Active pupils whose family has a guardian with this email, by first name.
export async function childrenOf(tx: TenantTx, email: string): Promise<Child[]> {
  if (!email) return [];
  const families = tx
    .select({ id: guardians.familyId })
    .from(guardians)
    .where(sql`lower(${guardians.email}) = ${email.toLowerCase()}`);
  const rows = await tx
    .select({
      id: pupils.id,
      firstName: pupils.firstName,
      lastName: pupils.lastName,
      admissionNumber: pupils.admissionNumber,
      familyId: pupils.familyId,
      armId: pupils.classArmId,
      className: classes.name,
      armName: classArms.name,
      level: classes.level,
      photoUpdatedAt: pupils.photoUpdatedAt,
    })
    .from(pupils)
    .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
    .leftJoin(classes, eq(classes.id, classArms.classId))
    .where(and(inArray(pupils.familyId, families), eq(pupils.status, "active")))
    .orderBy(pupils.firstName, pupils.lastName);
  return rows.map((r) => ({
    id: r.id,
    firstName: r.firstName,
    name: `${r.firstName} ${r.lastName}`,
    admissionNumber: r.admissionNumber,
    familyId: r.familyId,
    armId: r.armId,
    className: r.className && r.armName ? armDisplayName(r.className, r.armName) : "No class yet",
    level: r.level,
    photoVersion: r.photoUpdatedAt?.getTime() ?? null,
  }));
}

export type MyChildren = { children: Child[]; child: Child | null };

// The parent's children and the one being looked at: the one asked for (?child=), else the
// first. child is null when the id asked for is not one of theirs (the page shows "not found")
// or when they have no children on record.
export async function myChildren(tx: TenantTx, actor: Actor, childId?: string): Promise<MyChildren> {
  assertCan(actor, "portal.view");
  const children = await childrenOf(tx, actor.email);
  const child = childId ? (children.find((c) => c.id === childId) ?? null) : (children[0] ?? null);
  return { children, child };
}

// For actions on one child: throws the same "not found" a page shows, so a hand-made POST with
// another family's pupil learns nothing.
export async function requireMyChild(tx: TenantTx, actor: Actor, childId: string): Promise<Child> {
  const { child } = await myChildren(tx, actor, childId);
  if (!child) throw new NotYourChildError();
  return child;
}

export class NotYourChildError extends Error {
  constructor() {
    super("That pupil was not found.");
    this.name = "NotYourChildError";
  }
}

export const photoUrlFor = (childId: string, version: number) => `/parent/photo?child=${childId}&v=${version}`;
