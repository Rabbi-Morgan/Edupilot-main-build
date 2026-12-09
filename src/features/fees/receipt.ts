// One receipt (Figma A08.3, A08.m4): proof of one confirmed payment. "Paid now" per line comes
// from the same payment order as the fee block (ledger-calc.ts). Payments confirmed earlier count
// as "paid before", in the order they were confirmed.
import { desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { guardians, invoices, payments } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";
import { schoolOf } from "@/features/reports/cards";
import { InputError } from "@/lib/input-error";
import { assertInvoices } from "./access";
import { feeToday } from "./block";
import { feeLinesNet, paidNowByLine } from "./ledger-calc";
import { loadInvoices, type InvoiceRow, type PaymentRow } from "./ledger";

export type Receipt = {
  school: Awaited<ReturnType<typeof schoolOf>>;
  invoice: InvoiceRow;
  payment: PaymentRow;
  receivedFrom: string;
  lines: { id: string; name: string; billed: number; paidNow: number }[];
  balanceAfter: number;
};

export async function getReceipt(actor: Actor, paymentId: string, now = new Date(), db: Db = getDb()): Promise<Receipt> {
  assertInvoices(actor);
  return withSchool(actor.schoolId, (tx) => loadReceipt(tx, paymentId, now), db);
}

// The receipt with no permission check: staff go through getReceipt, parents through the
// portal (S11), which first checks the payment is for one of their children.
export async function loadReceipt(tx: TenantTx, paymentId: string, now: Date): Promise<Receipt> {
  const { today } = await feeToday(tx, now);
  const [row] = await tx.select({ invoiceId: payments.invoiceId }).from(payments).where(eq(payments.id, paymentId));
  if (!row) throw new InputError("That receipt was not found.");
  const [invoice] = await loadInvoices(tx, eq(invoices.id, row.invoiceId), today);
  const payment = invoice.payments.find((p) => p.id === paymentId)!;
  if (!payment.receiptNumber) throw new InputError("This payment has not been confirmed, so it has no receipt yet.");
  const earlier = invoice.payments
    .filter((p) => p.status === "confirmed" && p.id !== payment.id && p.decidedAt && payment.decidedAt && p.decidedAt < payment.decidedAt)
    .reduce((sum, p) => sum + (p.confirmedAmount ?? 0), 0);
  const amount = payment.confirmedAmount ?? 0;
  const net = feeLinesNet(invoice.lines);
  const share = paidNowByLine(net, earlier, amount);
  const [payer] = await tx
    .select({ name: guardians.fullName })
    .from(guardians)
    .where(eq(guardians.familyId, invoice.familyId))
    .orderBy(desc(guardians.isPrimary), guardians.createdAt);
  return {
    school: await schoolOf(tx),
    invoice,
    payment,
    receivedFrom: payer?.name ?? "",
    lines: net.map((l) => ({ id: l.id, name: l.name, billed: l.due, paidNow: share.get(l.id) ?? 0 })),
    balanceAfter: Math.max(0, invoice.total - earlier - amount),
  };
}
