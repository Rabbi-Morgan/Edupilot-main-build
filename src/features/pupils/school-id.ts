// School ID (admission number) format, confirmed by the owner in S3:
//   <short name>/<year admitted>/<4-digit number>, e.g. WIS/2026/0413.
// The number carries on from the school's highest number so far (it does not restart each
// year). Imported pupils keep the ID they already have.
import { sql } from "drizzle-orm";
import { pupils, schoolProfiles, schools } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";

// "Wakefield International School" with no short name → "WIS".
export function schoolIdPrefix(shortName: string, schoolName: string): string {
  const short = shortName.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (short) return short;
  const initials = schoolName
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return initials.slice(0, 5) || "SCH";
}

// The number at the end of an ID: "WIS/2022/0412" → 412. Null if there is none.
export function idNumber(admissionNumber: string): number | null {
  const match = /(\d+)$/.exec(admissionNumber);
  return match ? Number(match[1]) : null;
}

// Hands out school IDs inside one transaction. Takes a lock first, so two people adding a
// pupil at the same moment cannot get the same number.
export async function admissionNumberIssuer(tx: TenantTx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('admission:' || current_setting('app.school_id')))`);
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const [profile] = await tx.select({ shortName: schoolProfiles.shortName }).from(schoolProfiles);
  const prefix = schoolIdPrefix(profile?.shortName ?? "", school?.name ?? "");
  const existing = await tx.select({ n: pupils.admissionNumber }).from(pupils);
  let highest = existing.reduce((max, row) => Math.max(max, idNumber(row.n) ?? 0), 0);

  return {
    // Year from the admission date, e.g. "2026-09-14" → 2026.
    next(admissionDate: string): string {
      highest += 1;
      return `${prefix}/${admissionDate.slice(0, 4)}/${String(highest).padStart(4, "0")}`;
    },
    // An imported ID raises the counter, so later IDs do not collide with it.
    noteUsed(admissionNumber: string) {
      highest = Math.max(highest, idNumber(admissionNumber) ?? 0);
    },
  };
}
