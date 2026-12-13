// Staff ID (Figma A19.2 "Created when you save"): <prefix>-S-<4-digit number>, e.g. WIS-S-0049.
// The prefix is the School ID prefix (pupils/school-id.ts); the number carries on from the
// school's highest. Handed out under a lock, so two people adding staff cannot get the same one.
import { sql } from "drizzle-orm";
import { schoolProfiles, schools, staff } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { idNumber, schoolIdPrefix } from "@/features/pupils/school-id";

export function formatStaffNumber(prefix: string, n: number): string {
  return `${prefix}-S-${String(n).padStart(4, "0")}`;
}

export async function nextStaffNumber(tx: TenantTx): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('staff-number:' || current_setting('app.school_id')))`);
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const [profile] = await tx.select({ shortName: schoolProfiles.shortName }).from(schoolProfiles);
  const existing = await tx.select({ n: staff.staffNumber }).from(staff);
  const highest = existing.reduce((max, row) => Math.max(max, idNumber(row.n) ?? 0), 0);
  return formatStaffNumber(schoolIdPrefix(profile?.shortName ?? "", school?.name ?? ""), highest + 1);
}
