// S24 support access rules with no database (Figma P03): scopes, durations, and a grant's state.
import type { SupportGrant, SupportScope } from "@/db/schema";

export const SUPPORT_SCOPES: { key: SupportScope; label: string }[] = [
  { key: "pupils", label: "Read-only: pupils list" },
  { key: "attendance", label: "Read-only: attendance" },
  { key: "fees", label: "Read-only: fees list" },
];
export const SUPPORT_HOURS = [1, 2, 4, 8, 24, 48];

export function scopeLabel(scope: string): string {
  return SUPPORT_SCOPES.find((s) => s.key === scope)?.label ?? scope;
}

export type SupportState = "requested" | "open" | "ended" | "declined" | "cancelled";

// Open only while granted, before endsAt and not ended early: access ends by itself on time.
export function supportState(grant: Pick<SupportGrant, "status" | "endsAt" | "endedAt">, now: Date): SupportState {
  if (grant.status === "requested") return "requested";
  if (grant.status === "declined") return "declined";
  if (grant.status === "cancelled") return "cancelled";
  if (grant.endedAt || !grant.endsAt || grant.endsAt.getTime() <= now.getTime()) return "ended";
  return "open";
}

export const SUPPORT_STATE_LABEL: Record<SupportState, string> = {
  requested: "Requested",
  open: "Open",
  ended: "Ended",
  declined: "Declined",
  cancelled: "Cancelled",
};

// "In 3 h", "In 25 min".
export function timeLeft(endsAt: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((endsAt.getTime() - now.getTime()) / 60_000));
  return minutes >= 60 ? `In ${Math.round(minutes / 60)} h` : `In ${minutes} min`;
}
