// Reads the audit log for the Audit log page (Figma A04.3).
import { and, desc, gt, ilike, like, notLike, or } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { auditLog, type AuditEntry } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";

// Figma filter chips: Last 7 days · All actions · Sign-ins · Changes · Exports.
export type AuditKind = "all" | "sign-ins" | "changes" | "exports";
export type AuditRange = "7d" | "all";

const PAGE_SIZE = 100;

export async function listAudit(
  actor: Actor,
  filters: { kind?: AuditKind; range?: AuditRange; search?: string } = {},
  db: Db = getDb(),
): Promise<AuditEntry[]> {
  assertCan(actor, "audit.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const conditions = [];
      if ((filters.range ?? "7d") === "7d") {
        conditions.push(gt(auditLog.createdAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)));
      }
      // Action names start with their area: "auth.", "user.", "permission.", "export."…
      if (filters.kind === "sign-ins") conditions.push(like(auditLog.action, "auth.%"));
      if (filters.kind === "exports") conditions.push(like(auditLog.action, "export.%"));
      if (filters.kind === "changes") {
        conditions.push(notLike(auditLog.action, "auth.%"), notLike(auditLog.action, "export.%"));
      }
      const search = filters.search?.trim();
      if (search) {
        conditions.push(
          or(ilike(auditLog.actorName, `%${search}%`), ilike(auditLog.recordLabel, `%${search}%`)),
        );
      }
      return tx
        .select()
        .from(auditLog)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(auditLog.createdAt))
        .limit(PAGE_SIZE);
    },
    db,
  );
}
