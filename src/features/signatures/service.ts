// S22 signatures (Figma A07.22 class teacher, A07.23 Head of School): "My signature", drawn or
// uploaded. Report cards have two spaces, the class teacher and the Director (owner's choice);
// both are frozen onto the class's cards when it is approved (owner's choice: no extra submit
// step) and removed when it is reopened. Only you can change your own signature; each change
// is a new row and an audit record.
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { armClassTeachers, groups, signatures, staff, userGroups } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { can, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";

export const SIGNATURE_MAX_BYTES = 60 * 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type SignatureRole = "director" | "class_teacher";

// Who has a "My signature" page: Directors (the Head of School line) and anyone who enters
// scores (class teachers sign above "Class teacher").
export function signatureRole(actor: Pick<Actor, "groups" | "permissions">): SignatureRole | null {
  if (actor.groups.some((g) => g.key === "director")) return "director";
  if (can(actor as Actor, "scores.enter")) return "class_teacher";
  return null;
}

export function toDataUrl(image: Buffer): string {
  return `data:image/png;base64,${image.toString("base64")}`;
}

async function latestOf(tx: TenantTx, userIds: string[]) {
  if (userIds.length === 0) return null;
  const [row] = await tx
    .select({ id: signatures.id, image: signatures.image })
    .from(signatures)
    .where(inArray(signatures.userId, userIds))
    .orderBy(desc(signatures.createdAt))
    .limit(1);
  return row ?? null;
}

export async function getMySignature(actor: Actor, db: Db = getDb()) {
  const role = signatureRole(actor);
  if (!role) throw new ForbiddenError("results signature");
  const row = await withSchool(actor.schoolId, (tx) => latestOf(tx, [actor.userId]), db);
  return { role, image: row ? toDataUrl(row.image) : null };
}

export async function saveMySignature(actor: Actor, image: Buffer, db: Db = getDb()): Promise<void> {
  if (!signatureRole(actor)) throw new ForbiddenError("results signature");
  if (image.length === 0) throw new InputError("Draw or upload your signature first.");
  if (image.length > SIGNATURE_MAX_BYTES) throw new InputError("The signature image is too large. Draw it again or upload a smaller image.");
  if (!image.subarray(0, 8).equals(PNG)) throw new InputError("The signature must be a PNG image.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.insert(signatures).values({ schoolId: actor.schoolId, userId: actor.userId, image }).returning({ id: signatures.id });
      // The image itself is not copied into the audit log: the row id says which one.
      await auditAs(tx, actor, {
        action: "signature.changed",
        summary: `${actor.fullName} changed their signature`,
        recordType: "signature",
        recordId: row.id,
        recordLabel: actor.fullName,
      });
    },
    db,
  );
}

// At approval: the class teacher's current signature and the Director's (the approver's own when
// the approver is a Director, otherwise the Director who saved one most recently).
export async function signaturesForApproval(tx: TenantTx, armId: string, approver: Actor) {
  const [teacher] = await tx
    .select({ userId: staff.userId })
    .from(armClassTeachers)
    .innerJoin(staff, eq(staff.id, armClassTeachers.staffId))
    .where(eq(armClassTeachers.classArmId, armId));
  const classTeacher = teacher?.userId ? await latestOf(tx, [teacher.userId]) : null;
  let director = approver.groups.some((g) => g.key === "director") ? await latestOf(tx, [approver.userId]) : null;
  if (!director) {
    const directors = await tx
      .select({ userId: userGroups.userId })
      .from(userGroups)
      .innerJoin(groups, eq(groups.id, userGroups.groupId))
      .where(and(eq(groups.key, "director")));
    director = await latestOf(tx, directors.map((d) => d.userId));
  }
  return { classTeacherSignatureId: classTeacher?.id ?? null, directorSignatureId: director?.id ?? null };
}

// The frozen images, for the card.
export async function signatureImages(tx: TenantTx, ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = ids.filter((id): id is string => Boolean(id));
  if (wanted.length === 0) return new Map();
  const rows = await tx.select({ id: signatures.id, image: signatures.image }).from(signatures).where(inArray(signatures.id, wanted));
  return new Map(rows.map((r) => [r.id, toDataUrl(r.image)]));
}
