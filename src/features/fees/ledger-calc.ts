// Invoice sums as plain functions (tested in tests/s9-fees.test.ts).
// Money paid is shared out over the fee lines in a fixed order: lines that count toward the fee
// block (school fees) first, then the rest in the order they were billed. The same order is
// used for the receipt's "Paid now" column and for the fee block, so they always agree.
import type { ChipTone } from "@/components/StatusChip/StatusChip";

export type LedgerLine = {
  id: string;
  kind: "fee" | "adjustment";
  name: string;
  amount: number;
  blocksAccess: boolean;
  adjustsLineId: string | null;
};

export type FeeLineNet = { id: string; name: string; billed: number; adjusted: number; due: number; blocksAccess: boolean };

// Each fee line with its adjustments added in, in payment order.
export function feeLinesNet(lines: LedgerLine[]): FeeLineNet[] {
  const fees = lines.filter((l) => l.kind === "fee");
  const net = fees.map((fee) => {
    const adjusted = lines.filter((l) => l.kind === "adjustment" && l.adjustsLineId === fee.id).reduce((sum, l) => sum + l.amount, 0);
    return { id: fee.id, name: fee.name, billed: fee.amount, adjusted, due: Math.max(0, fee.amount + adjusted), blocksAccess: fee.blocksAccess };
  });
  return [...net.filter((l) => l.blocksAccess), ...net.filter((l) => !l.blocksAccess)];
}

export function invoiceTotal(lines: LedgerLine[]): number {
  return feeLinesNet(lines).reduce((sum, l) => sum + l.due, 0);
}

// How much of `amount` lands on each line, paying lines in order.
export function allocate(lines: FeeLineNet[], amount: number): Map<string, number> {
  const out = new Map<string, number>();
  let left = amount;
  for (const line of lines) {
    const share = Math.min(line.due, Math.max(0, left));
    out.set(line.id, share);
    left -= share;
  }
  return out;
}

// The receipt's "Paid now": what this payment added to each line, given what was paid before.
export function paidNowByLine(lines: FeeLineNet[], paidBefore: number, payment: number): Map<string, number> {
  const before = allocate(lines, paidBefore);
  const after = allocate(lines, paidBefore + payment);
  return new Map(lines.map((l) => [l.id, (after.get(l.id) ?? 0) - (before.get(l.id) ?? 0)]));
}

export type InvoiceStatus = "paid" | "part_paid" | "unpaid" | "overdue";

export function invoiceStatus(total: number, paid: number, dueOn: string, today: string): InvoiceStatus {
  if (paid >= total) return "paid";
  if (today > dueOn) return "overdue";
  return paid > 0 ? "part_paid" : "unpaid";
}

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: ChipTone }> = {
  paid: { label: "Paid", tone: "success" },
  part_paid: { label: "Part paid", tone: "warning" },
  unpaid: { label: "Unpaid", tone: "neutral" },
  overdue: { label: "Overdue", tone: "danger" },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  claimed: { label: "To confirm", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  reversed: { label: "Reversed", tone: "neutral" },
};
