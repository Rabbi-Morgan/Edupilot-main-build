// What the Administrator sees about a person's sign-in (never a password): one of
//   Active · Locked · Invited · Invitation expired · Not invited yet · Disabled
// Pure function: tested in tests/auth-passwords.test.ts.
import type { UserStatus } from "@/db/schema";

export type AccountStatus = "Active" | "Locked" | "Invited" | "Invitation expired" | "Not invited yet" | "Disabled";

export type LatestInvitation = { expiresAt: Date; usedAt: Date | null; revokedAt: Date | null } | null;

export function accountStatus(user: { status: UserStatus; lockedUntil: Date | null }, invitation: LatestInvitation, now: Date): AccountStatus {
  if (user.status === "disabled") return "Disabled";
  if (user.status === "active") return user.lockedUntil && user.lockedUntil > now ? "Locked" : "Active";
  // Invited: waiting to set a password. The newest invitation says whether the link still works.
  if (!invitation) return "Not invited yet";
  if (!invitation.usedAt && !invitation.revokedAt && invitation.expiresAt > now) return "Invited";
  return "Invitation expired";
}
