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
