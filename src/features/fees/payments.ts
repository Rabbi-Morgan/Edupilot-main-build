// Bank transfers (brief 14.2, Figma A08 "Confirm payment"). Flow: the office records the
// parent's transfer (claimed) → the Accountant or Director confirms it (a receipt number is
// given, the parent gets the receipt) or rejects it. A confirmed payment is never edited or
// deleted: a mistake is reversed, with a reason. Only confirmed amounts change a balance.
//
// Fraud controls (brief 14.2): bank reference and amount are required, a reference can be used
// once, everything is audited, and nobody confirms a payment they recorded themselves.
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { invoices, payments } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { feeToday } from "./block";
import { bankDetails, payerEmail, receiptEmail, sendFeeEmails, type FeeEmail } from "./emails";
import { loadInvoice } from "./ledger";
import { naira, parseAmount } from "./money";

export type RecordInput = { invoiceId: string; reference: string; amount: string; transferDate: string };

async function referenceUsedOn(tx: TenantTx, reference: string): Promise<string | null> {
  const [row] = await tx
    .select({ number: invoices.number })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .where(and(sql`lower(${payments.reference}) = lower(${reference})`, ne(payments.status, "rejected")));
  return row?.number ?? null;
}

export async function recordPayment(actor: Actor, input: RecordInput, now = new Date(), db: Db = getDb()): Promise<string> {
  assertCan(actor, "payments.record");
  return withSchool(actor.schoolId, (tx) => insertClaim(tx, actor, input, now), db);
}

// The claim itself, shared by the office (recordPayment) and the parent portal (S11, where the
// parent enters their own bank reference). The caller checks who may claim on this invoice.
export async function insertClaim(tx: TenantTx, actor: Actor, input: RecordInput, now: Date): Promise<string> {
  const reference = input.reference.trim();
  if (!reference) throw new InputError("Enter the bank reference from the transfer.");
  const amount = parseAmount(input.amount);
  const transferDate = parseDate(input.transferDate);
  if (!transferDate) throw new InputError("Enter the date of the transfer.");
  const { today } = await feeToday(tx, now);
  if (transferDate > today) throw new InputError("The transfer date cannot be in the future.");
  const invoice = await loadInvoice(tx, input.invoiceId, today);
  if (!invoice) throw new InputError("That invoice was not found.");
  const usedOn = await referenceUsedOn(tx, reference);
  if (usedOn) throw new InputError(`This bank reference was already used on ${usedOn}. Check the transfer before recording it again.`);
  const open = invoice.balance - invoice.awaiting;
  if (amount > open) {
    throw new InputError(
      open <= 0
        ? `${invoice.number} has nothing left to pay once the payments waiting for confirmation are confirmed.`
        : `The amount is more than what is left to pay on ${invoice.number} (${naira(open)}). Overpayments are not handled yet.`,
    );
  }
  const [row] = await tx
    .insert(payments)
    .values({ schoolId: actor.schoolId, invoiceId: invoice.id, reference, claimedAmount: amount, transferDate, recordedBy: actor.userId })
    .returning({ id: payments.id });
  await auditAs(tx, actor, {
    action: "payment.recorded",
    summary: `Recorded a ${naira(amount)} transfer for ${invoice.pupilName} (${invoice.number})`,
    recordType: "payment",
    recordId: row.id,
    recordLabel: `${invoice.number} · ${reference}`,
    newValue: { reference, amount, transferDate, status: "claimed" },
  });
  return row.id;
}

async function paymentWithInvoice(tx: TenantTx, paymentId: string, today: string) {
  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId));
  if (!payment) throw new InputError("That payment was not found.");
  const invoice = await loadInvoice(tx, payment.invoiceId, today);
  if (!invoice) throw new InputError("That payment's invoice was not found.");
  return { payment, invoice };
}

// The confirmed amount may differ from the claim (brief 14.2: what reached the bank counts).
export async function confirmPayment(actor: Actor, input: { paymentId: string; amount: string }, now = new Date(), db: Db = getDb()): Promise<string> {
  assertCan(actor, "payments.confirm");
  const emails: FeeEmail[] = [];
  const receiptNumber = await withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      const { payment, invoice } = await paymentWithInvoice(tx, input.paymentId, today);
      if (payment.status !== "claimed") throw new InputError("This payment has already been decided.");
      if (payment.recordedBy === actor.userId) {
        throw new InputError("You recorded this payment, so someone else (the Accountant or the Director) must confirm it.");
      }
      const amount = input.amount.trim() ? parseAmount(input.amount, "the amount received") : payment.claimedAmount;
      if (amount > invoice.balance) throw new InputError(`The amount is more than the balance of ${invoice.number} (${naira(invoice.balance)}).`);
      const count = invoice.payments.filter((p) => p.receiptNumber).length;
      const number = `RCT-${invoice.number.replace(/\D/g, "")}-${String(count + 1).padStart(2, "0")}`;
      await tx
        .update(payments)
        .set({ status: "confirmed", confirmedAmount: amount, receiptNumber: number, decidedBy: actor.userId, decidedAt: now })
        .where(eq(payments.id, payment.id));
      await auditAs(tx, actor, {
        action: "payment.confirmed",
        summary: `Confirmed ${naira(amount)} from ${invoice.pupilName} (${invoice.number}), receipt ${number}`,
        recordType: "payment",
        recordId: payment.id,
        recordLabel: `${invoice.number} · ${payment.reference}`,
        oldValue: { status: "claimed", claimedAmount: payment.claimedAmount },
        newValue: { status: "confirmed", confirmedAmount: amount, receiptNumber: number },
      });
      const to = await payerEmail(tx, invoice.familyId);
      if (to) {
        const bank = await bankDetails(tx);
        emails.push(
          receiptEmail({
            to,
            schoolName: bank.schoolName,
            receiptNumber: number,
            invoiceNumber: invoice.number,
            pupilName: invoice.pupilName,
            amount,
            balance: invoice.balance - amount,
          }),
        );
      }
      return number;
    },
    db,
  );
  await sendFeeEmails(actor.schoolId, emails, db);
  return receiptNumber;
}

async function decideWithReason(
  actor: Actor,
  input: { paymentId: string; reason: string },
  from: "claimed" | "confirmed",
  now: Date,
  db: Db,
): Promise<void> {
  assertCan(actor, "payments.confirm");
  const reason = input.reason.trim();
  if (!reason) throw new InputError("Enter the reason. It is kept in the audit log.");
  const to = from === "claimed" ? "rejected" : "reversed";
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      const { payment, invoice } = await paymentWithInvoice(tx, input.paymentId, today);
      if (payment.status !== from) {
        throw new InputError(from === "claimed" ? "Only a payment waiting for confirmation can be rejected." : "Only a confirmed payment can be reversed.");
      }
      await tx
        .update(payments)
        .set(to === "rejected" ? { status: to, note: reason, decidedBy: actor.userId, decidedAt: now } : { status: to, note: reason, reversedBy: actor.userId, reversedAt: now })
        .where(eq(payments.id, payment.id));
      const amount = payment.confirmedAmount ?? payment.claimedAmount;
      await auditAs(tx, actor, {
        action: `payment.${to}`,
        summary: `${to === "rejected" ? "Rejected" : "Reversed"} the ${naira(amount)} payment for ${invoice.pupilName} (${invoice.number})`,
        recordType: "payment",
        recordId: payment.id,
        recordLabel: `${invoice.number} · ${payment.reference}`,
        oldValue: { status: from },
        newValue: { status: to, reason },
      });
    },
    db,
  );
}

export function rejectPayment(actor: Actor, input: { paymentId: string; reason: string }, now = new Date(), db: Db = getDb()) {
  return decideWithReason(actor, input, "claimed", now, db);
}

// Undoes a confirmed payment (e.g. the transfer bounced). The receipt stays, marked reversed.
export function reversePayment(actor: Actor, input: { paymentId: string; reason: string }, now = new Date(), db: Db = getDb()) {
  return decideWithReason(actor, input, "confirmed", now, db);
}
