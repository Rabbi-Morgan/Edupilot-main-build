// The fee block rule (brief 14.3), as plain functions so it can be tested without a database.
//
// A pupil's results are hidden from their parents when, for any invoice:
//   - the block has started: the term opened (day 1) at least `weeks` weeks ago, so with 6 weeks
//     the block starts on day 43;
//   - something is still unpaid on lines that "count toward the fee block" (the school fees
//     item). Confirmed payments pay those lines first, so a parent's money lifts the block soonest;
//   - the invoice has no instalment plan that is on schedule;
// and no override for the pupil is in force. Staff are never blocked.
import type { Instalment } from "@/db/schema";
import { addDays } from "./money";

export type BlockInvoice = {
  termOpensOn: string;
  // Sum of the lines that count toward the block (fees and their adjustments).
  blockingTotal: number;
  // Confirmed (and not reversed) payments: amount and transfer date.
  paid: { amount: number; on: string }[];
  plan: Instalment[] | null;
};

export function blockStartsOn(termOpensOn: string, weeks: number): string {
  return addDays(termOpensOn, weeks * 7);
}

export function paidTotal(paid: { amount: number }[]): number {
  return paid.reduce((sum, p) => sum + p.amount, 0);
}

export function blockingUnpaid(invoice: BlockInvoice): number {
  return Math.max(0, invoice.blockingTotal - paidTotal(invoice.paid));
}

// On schedule = every instalment due before today was covered, by its due date, by the money
// transferred up to that date. One missed instalment ends the exemption for good, even if the
// parent catches up later (brief 14.3: "one missed instalment ends the exemption").
export function planOnSchedule(plan: Instalment[], paid: { amount: number; on: string }[], today: string): boolean {
  const sorted = [...plan].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  let due = 0;
  for (const instalment of sorted) {
    due += instalment.amount;
    if (instalment.dueOn >= today) break;
    const paidByThen = paidTotal(paid.filter((p) => p.on <= instalment.dueOn));
    if (paidByThen < due) return false;
  }
  return true;
}

export function invoiceBlocks(invoice: BlockInvoice, today: string, weeks: number): boolean {
  if (today < blockStartsOn(invoice.termOpensOn, weeks)) return false;
  if (blockingUnpaid(invoice) <= 0) return false;
  if (invoice.plan && planOnSchedule(invoice.plan, invoice.paid, today)) return false;
  return true;
}

export function overrideInForce(override: { expiresOn: string | null } | undefined, today: string): boolean {
  return Boolean(override) && (override!.expiresOn === null || today <= override!.expiresOn);
}
