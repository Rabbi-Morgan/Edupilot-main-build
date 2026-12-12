// Writes one audit record. Call it inside the same transaction as the change it
// describes, so the change and its record are saved together or not at all.
import type { DbOrTx } from "@/db/client";
import { auditLog } from "@/db/schema";

export type AuditInput = {
  schoolId: string;
  actorUserId: string | null;
  actorName: string;
  action: string;
  summary: string;
  recordType?: string;
  recordId?: string;
  recordLabel?: string;
  oldValue?: unknown;
  newValue?: unknown;
  source?: string;
  result?: "done" | "blocked";
};

export async function recordAudit(db: DbOrTx, entry: AuditInput): Promise<void> {
  await db.insert(auditLog).values({
    schoolId: entry.schoolId,
    actorUserId: entry.actorUserId,
    actorName: entry.actorName,
    action: entry.action,
    summary: entry.summary,
    recordType: entry.recordType,
    recordId: entry.recordId,
    recordLabel: entry.recordLabel,
    oldValue: entry.oldValue ?? null,
    newValue: entry.newValue ?? null,
    source: entry.source ?? "School app",
    result: entry.result ?? "done",
  });
}

// Many audit records in one insert (for bulk jobs such as making parent accounts), with the
// same defaults as recordAudit. Same rule: inside the transaction of the change.
export async function recordAudits(db: DbOrTx, entries: AuditInput[]): Promise<void> {
  for (let i = 0; i < entries.length; i += 500) {
    await db.insert(auditLog).values(
      entries.slice(i, i + 500).map((entry) => ({
        schoolId: entry.schoolId,
        actorUserId: entry.actorUserId,
        actorName: entry.actorName,
        action: entry.action,
        summary: entry.summary,
        recordType: entry.recordType,
        recordId: entry.recordId,
        recordLabel: entry.recordLabel,
        oldValue: entry.oldValue ?? null,
        newValue: entry.newValue ?? null,
        source: entry.source ?? "School app",
        result: entry.result ?? "done",
      })),
    );
  }
}

// recordAudit with the school and the person filled in from the signed-in actor.
export function auditAs(
  db: DbOrTx,
  actor: { schoolId: string; userId: string; fullName: string },
  entry: Omit<AuditInput, "schoolId" | "actorUserId" | "actorName">,
): Promise<void> {
  return recordAudit(db, { schoolId: actor.schoolId, actorUserId: actor.userId, actorName: actor.fullName, ...entry });
}
