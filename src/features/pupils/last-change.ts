// "Last changed by … · Today, 14:02" for one record (pupil, staff…), read from the audit log.
import { and, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { auditLog } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";

export async function lastChangeOf(actor: Actor, recordType: string, recordId: string, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ actorName: auditLog.actorName, createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(and(eq(auditLog.recordType, recordType), eq(auditLog.recordId, recordId)))
        .orderBy(desc(auditLog.createdAt))
        .limit(1);
      return row ?? null;
    },
    db,
  );
}
