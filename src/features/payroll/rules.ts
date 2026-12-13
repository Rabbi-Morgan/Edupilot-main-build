// S23 payroll rules with no database: net pay, months, masked account numbers and reading the
// allowance and deduction lines people type. Amounts are whole naira (as fees).
import type { PayItem, PayLineStatus } from "@/db/schema";
import type { Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";

// Plan S23: net pay = basic + fixed allowances − deductions entered by hand. No tax or pension.
export function netPay(basic: number, allowances: PayItem[], deductions: PayItem[]): number {
  const sum = (items: PayItem[]) => items.reduce((total, i) => total + i.amount, 0);
  return basic + sum(allowances) - sum(deductions);
}

export function totalOf(items: PayItem[]): number {
  return items.reduce((total, i) => total + i.amount, 0);
}

// "2026-11" or "2026-11-01" → "2026-11-01"; the run's key.
export function monthStart(input: string): string {
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(input.trim());
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new InputError("Choose a month.");
  return `${m[1]}-${m[2]}-01`;
}

// "November 2026".
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

// The month after the latest run, or this month: "Start November run".
export function nextMonth(latest: string | null, today: string): string {
  if (!latest) return `${today.slice(0, 7)}-01`;
  const [y, m] = latest.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

// "****4821": the account number shown everywhere except the pay record itself (Figma A19.10).
export function maskAccount(number: string): string {
  const digits = number.replace(/\D/g, "");
  return digits ? `****${digits.slice(-4)}` : "";
}

export const LINE_STATUS_LABEL: Record<PayLineStatus, string> = { unpaid: "Unpaid", paid: "Paid", held: "On leave, held" };

// Lines typed one per row: "Transport, 15000". Empty rows are skipped.
export function parsePayItems(text: string, label: string): PayItem[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.+?)[,:]\s*₦?\s*([\d,]+)$/.exec(line);
      if (!m) throw new InputError(`Write each ${label} as "Name, amount", e.g. "Transport, 15000".`);
      const amount = Number(m[2].replace(/,/g, ""));
      if (!Number.isInteger(amount) || amount <= 0) throw new InputError(`Enter each ${label} amount in whole naira above zero.`);
      return { name: m[1].trim(), amount };
    });
}

export function formatPayItems(items: PayItem[]): string {
  return items.map((i) => `${i.name}, ${i.amount}`).join("\n");
}

// Menu and pages: the Accountant prepares and pays; the Director views. Both need the school's
// payroll switch (the permissions are removed when it is off, school-features/rules.ts).
export function mayViewPayroll(actor: Pick<Actor, "permissions">): boolean {
  return actor.permissions.has("payroll.view") || actor.permissions.has("payroll.manage");
}
export function mayManagePayroll(actor: Pick<Actor, "permissions">): boolean {
  return actor.permissions.has("payroll.manage");
}
