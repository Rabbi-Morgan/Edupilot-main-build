// Transport rules with no database, so tests can check them directly (brief 17, role matrix A12).
import { InputError } from "@/lib/input-error";

// Role matrix A12: "capacity warnings at 80 and 95 percent". A full bus refuses another pupil
// (owner's choice).
export const SEAT_WARN_PERCENT = 80;
export const SEAT_ALMOST_FULL_PERCENT = 95;

export type SeatLevel = "ok" | "busy" | "almost_full" | "full" | "no_bus";

export function seatPercent(taken: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.round((taken / capacity) * 100);
}

export function seatLevel(taken: number, capacity: number | null): SeatLevel {
  if (!capacity) return "no_bus";
  if (taken >= capacity) return "full";
  const percent = seatPercent(taken, capacity);
  if (percent >= SEAT_ALMOST_FULL_PERCENT) return "almost_full";
  if (percent >= SEAT_WARN_PERCENT) return "busy";
  return "ok";
}

// Figma A12.d4: "Licence valid", "Expires in 12 days" (within 30 days), or expired.
export const LICENCE_WARN_DAYS = 30;
export type LicenceState = { kind: "valid" | "expiring" | "expired" | "none"; days: number };

export function licenceState(expiresOn: string | null, today: string): LicenceState {
  if (!expiresOn) return { kind: "none", days: 0 };
  const days = Math.round((Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { kind: "expired", days };
  if (days <= LICENCE_WARN_DAYS) return { kind: "expiring", days };
  return { kind: "valid", days };
}

// "6:40" or "06:40" → "06:40"; empty stays empty (a stop used one way only).
export function parseStopTime(input: string, label: string): string {
  const text = input.trim();
  if (!text) return "";
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) throw new InputError(`Enter the ${label} as hours and minutes, like 06:40.`);
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

export type MidTermRule = "full_term" | "manual";

export const MID_TERM_RULES: { value: MidTermRule; label: string; help: string }[] = [
  {
    value: "full_term",
    label: "Full term fee",
    help: "Everyone on a bus when invoices are issued pays the whole zone fee, whatever day they joined.",
  },
  {
    value: "manual",
    label: "Accountant decides for late joiners",
    help: "Only pupils on a bus from the first day of term are billed. The Accountant enters a charge for later joiners.",
  },
];

// Whether issuing a term's invoices bills this assignment's zone fee. Ended assignments and
// ones that start after the term are never billed; with the "manual" rule, neither are pupils
// who joined after the term opened (plan S12: default full term until the school confirms).
export function billsForTerm(
  assignment: { status: "active" | "ended"; effectiveOn: string; endedOn: string | null },
  term: { opensOn: string; closesOn: string },
  rule: MidTermRule,
): boolean {
  if (assignment.status !== "active") return false;
  if (assignment.effectiveOn > term.closesOn) return false;
  if (rule === "manual" && assignment.effectiveOn > term.opensOn) return false;
  return true;
}

export function busLineName(zoneName: string): string {
  return `Transport · ${zoneName}`;
}
