// The invoice and receipt emails to parents. Each type has its on/off switch (School setup →
// Notifications: "New invoice", "Payment confirmed"). The school's bank account is in the
// invoice email, so the parent knows where to pay (brief 14.2). Queued after the change is saved
// and sent at once through the S10 message queue: a failure retries, shows in Notices → Queue and
// log, and never undoes an invoice or a confirmation.
import { desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { guardians, schoolProfiles, schools } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import type { EmailMessage } from "@/features/email/send";
import { deliverDue, enqueue } from "@/features/notices/queue";
import { formatDay } from "@/lib/format";
import { naira } from "./money";

export type FeeEmail = EmailMessage & { type: "invoice_issued" | "payment_confirmed" };

// The guardian the school contacts first, if they have an email address.
export async function payerEmail(tx: TenantTx, familyId: string): Promise<{ name: string; email: string } | null> {
  const rows = await tx
    .select({ name: guardians.fullName, email: guardians.email })
    .from(guardians)
    .where(eq(guardians.familyId, familyId))
    .orderBy(desc(guardians.isPrimary), guardians.createdAt);
  return rows.find((g) => g.email) ?? null;
}

export async function bankDetails(tx: TenantTx) {
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const [p] = await tx
    .select({ bankName: schoolProfiles.bankName, accountName: schoolProfiles.bankAccountName, accountNumber: schoolProfiles.bankAccountNumber })
    .from(schoolProfiles);
  return { schoolName: school?.name ?? "", bankName: p?.bankName ?? "", accountName: p?.accountName ?? "", accountNumber: p?.accountNumber ?? "" };
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function message(type: FeeEmail["type"], to: string, subject: string, lines: string[]): FeeEmail {
  return { type, to, subject, text: lines.join("\n"), html: lines.map((l) => `<p>${escape(l)}</p>`).join("") };
}

export function invoiceEmail(input: {
  to: { name: string; email: string };
  schoolName: string;
  number: string;
  pupilName: string;
  termLabel: string;
  lines: { name: string; amount: number }[];
  total: number;
  dueOn: string;
  bank: { bankName: string; accountName: string; accountNumber: string };
}): FeeEmail {
  const bank = input.bank.accountNumber
    ? [`Please pay by bank transfer to ${input.bank.accountName}, ${input.bank.bankName}, account number ${input.bank.accountNumber}.`]
    : ["The school will send you its bank account details."];
  return message("invoice_issued", input.to.email, `${input.schoolName}: invoice ${input.number} for ${input.pupilName}`, [
    `Dear ${input.to.name},`,
    `Here is ${input.pupilName}'s invoice ${input.number} for ${input.termLabel}.`,
    ...input.lines.map((l) => `${l.name}: ${naira(l.amount)}`),
    `Total: ${naira(input.total)}. Due by ${formatDay(input.dueOn)}.`,
    ...bank,
    `Write ${input.number} in the transfer narration, then send the bank reference to the school office so it can be confirmed.`,
    input.schoolName,
  ]);
}

export function receiptEmail(input: {
  to: { name: string; email: string };
  schoolName: string;
  receiptNumber: string;
  invoiceNumber: string;
  pupilName: string;
  amount: number;
  balance: number;
}): FeeEmail {
  return message("payment_confirmed", input.to.email, `${input.schoolName}: receipt ${input.receiptNumber}`, [
    `Dear ${input.to.name},`,
    `We have received ${naira(input.amount)} for ${input.pupilName} (invoice ${input.invoiceNumber}). Receipt number ${input.receiptNumber}.`,
    input.balance > 0 ? `Balance outstanding: ${naira(input.balance)}.` : "The invoice is now fully paid. Thank you.",
    input.schoolName,
  ]);
}

export async function sendFeeEmails(schoolId: string, emails: FeeEmail[], db: Db = getDb()): Promise<void> {
  if (emails.length === 0) return;
  try {
    await withSchool(
      schoolId,
      (tx) => enqueue(tx, schoolId, emails.map((e) => ({ type: e.type, channel: "email" as const, recipient: e.to, subject: e.subject, body: e.text, html: e.html }))),
      db,
    );
    await deliverDue(schoolId, new Date(), db);
  } catch (error) {
    console.error("Fee emails were not queued:", error);
  }
}
