// Small helpers shared by the school setup services.
import type { TenantTx } from "@/db/tenant";
import { recordAudit, type AuditInput } from "@/features/audit/record";
import type { Actor } from "@/features/permissions/actor";

// A mistake the person can fix (shown next to the form). Anything else is a bug.
export class SetupInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SetupInputError";
  }
}

// recordAudit with the school and the person filled in from the actor.
export function auditSetup(
  tx: TenantTx,
  actor: Actor,
  entry: Omit<AuditInput, "schoolId" | "actorUserId" | "actorName">,
) {
  return recordAudit(tx, {
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    actorName: actor.fullName,
    ...entry,
  });
}

// Trims every string field, so "  Wakefield " and "Wakefield" are the same.
export function trimAll<T extends Record<string, string>>(input: T): T {
  return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v.trim()])) as T;
}
