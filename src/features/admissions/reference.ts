// Application references: APP-<year received>-<4-digit number>, e.g. APP-2027-0148 (Figma
// A11.d2). The number carries on across years, like School IDs, and is issued under a lock so
// two applications arriving at once never share one.
import { sql } from "drizzle-orm";
import { applications } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";

export async function nextApplicationReference(tx: TenantTx, receivedOn: Date = new Date()): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('application:' || current_setting('app.school_id')))`);
  const rows = await tx.select({ reference: applications.reference }).from(applications);
  const highest = rows.reduce((max, r) => Math.max(max, Number(/(\d+)$/.exec(r.reference)?.[1] ?? 0)), 0);
  return `APP-${receivedOn.getFullYear()}-${String(highest + 1).padStart(4, "0")}`;
}
