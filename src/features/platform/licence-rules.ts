// S24 licence rules with no database (Figma P02): a licence's state on a day, the amount due at
// renewal, and when the 60-day renewal reminder is due. Dates are "YYYY-MM-DD".
import type { PlatformLicence } from "@/db/schema";

export const REMINDER_DAYS = 60;

export function addYears(day: string, years: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

// Whole days from a to b (negative when b is earlier).
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export type LicenceState = "onboarding" | "overdue" | "invoice_sent" | "due" | "active";

// Figma P02 Status column. An invoice sent for the coming period shows "Invoice sent" until paid
// or overdue.
export function licenceState(input: { renewsOn: string | null; onboarding: boolean; invoiceOpen: boolean }, today: string): LicenceState {
  if (input.onboarding) return input.invoiceOpen ? "invoice_sent" : "onboarding";
  if (!input.renewsOn) return "active";
  const left = daysBetween(today, input.renewsOn);
  if (left < 0) return "overdue";
  if (input.invoiceOpen) return "invoice_sent";
  return left <= REMINDER_DAYS ? "due" : "active";
}

export function stateLabel(state: LicenceState, renewsOn: string | null, today: string): string {
  if (state === "due" && renewsOn) return `Due in ${daysBetween(today, renewsOn)} days`;
  return { onboarding: "Onboarding", overdue: "Overdue", invoice_sent: "Invoice sent", due: "Due", active: "Active" }[state];
}

// What the school pays at the next renewal: annual maintenance after a one-time licence, else the
// yearly licence fee. Amounts are whole naira, set per school by the owner.
export function renewalAmount(licence: Pick<PlatformLicence, "kind" | "maintenanceFee" | "licenceFee">): number {
  return licence.kind === "one_time" ? licence.maintenanceFee : licence.licenceFee;
}

// The reminder goes once per renewal date, from 60 days before until the date itself.
export function reminderDue(renewsOn: string | null, sentFor: string | null, today: string): boolean {
  if (!renewsOn || sentFor === renewsOn) return false;
  const left = daysBetween(today, renewsOn);
  return left >= 0 && left <= REMINDER_DAYS;
}

// LIC-2026-0001: the year it was made and a running number.
export function invoiceNumber(year: number, n: number): string {
  return `LIC-${year}-${String(n).padStart(4, "0")}`;
}
