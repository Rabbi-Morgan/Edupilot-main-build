// The platform audit log: every action the platform owner takes in the console.
//
// CENTRAL PLATFORM DATA: platform_audit has no school_id and no grant for the school app's role.
// Call recordPlatformAudit inside the same transaction as the change, so the change and its
// record are saved together or not at all. Figma P05 (the screen to read it) is not built yet.
import type { DbOrTx } from "@/db/client";
import { platformAudit } from "@/db/schema";

// The actions recorded so far.
export type PlatformAction =
  | "owner.signed_in"
  | "owner.locked"
  | "owner.password_set"
  | "owner.two_step_on"
  // Written by scripts/create-console-owner.mjs --reset-two-step.
  | "owner.two_step_reset"
  | "school.added"
  | "school.admin_invited"
  | "school.status_changed"
  | "school.features_changed"
  | "school.address_changed"
  | "school.imported"
  // S24
  | "licence.invoice_sent"
  | "licence.payment_recorded"
  | "licence.reminder_sent"
  | "support.requested"
  | "support.cancelled"
  | "support.ended"
  | "release.added"
  | "release.steps_changed"
  | "release.released"
  | "release.rolled_back"
  | "hosting.bill_added"
  | "hosting.bill_paid"
  | "hosting.card_changed"
  | "platform.settings_changed"
  // S25
  | "owner.sign_in_failed"
  | "audit.exported"
  | "export.requested"
  | "export.downloaded"
  | "export.failed"
  | "erasure.requested"
  | "erasure.cancelled"
  | "erasure.completed";

export type PlatformAuditInput = {
  owner: { id: string | null; fullName: string };
  action: PlatformAction;
  summary: string;
  school?: { id: string; name: string };
  oldValue?: unknown;
  newValue?: unknown;
};

export async function recordPlatformAudit(db: DbOrTx, entry: PlatformAuditInput): Promise<void> {
  await db.insert(platformAudit).values({
    ownerId: entry.owner.id,
    ownerName: entry.owner.fullName,
    action: entry.action,
    summary: entry.summary,
    schoolId: entry.school?.id,
    schoolName: entry.school?.name,
    oldValue: entry.oldValue,
    newValue: entry.newValue,
  });
}
