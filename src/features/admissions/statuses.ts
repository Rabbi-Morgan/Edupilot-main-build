// The four application statuses (owner's choice in S4: the plan's names) and how each
// is shown. Order here is the order of the pipeline columns.
import type { ApplicationStatus } from "@/db/schema";

export const STATUSES: { key: ApplicationStatus; label: string; tone: "info" | "warning" | "success" | "neutral" }[] = [
  { key: "received", label: "Received", tone: "info" },
  { key: "test_scheduled", label: "Test scheduled", tone: "warning" },
  { key: "admitted", label: "Admitted", tone: "success" },
  { key: "declined", label: "Declined", tone: "neutral" },
];

export function statusLabel(status: string): string {
  return STATUSES.find((s) => s.key === status)?.label ?? status;
}

export function statusTone(status: string) {
  return STATUSES.find((s) => s.key === status)?.tone ?? "neutral";
}

export function isStatus(value: string): value is ApplicationStatus {
  return STATUSES.some((s) => s.key === value);
}
