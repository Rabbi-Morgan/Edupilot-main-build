// "Last changed by Grace Adeyemi · Today, 14:02" under each setup page (Figma AuditFooter).
// Read from the audit log, so it is always the same story the log tells.
import { desc, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { auditLog } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";

export async function lastChange(actor: Actor, recordTypes: string[], db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ actorName: auditLog.actorName, createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(inArray(auditLog.recordType, recordTypes))
        .orderBy(desc(auditLog.createdAt))
        .limit(1);
      return row ?? null;
    },
    db,
  );
}
