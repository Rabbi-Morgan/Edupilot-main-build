// Loads invoices with their lines, payments and instalment plan, and works out the sums.
// Every fee page and the fee block read invoices through here, so a balance is computed in one
// place only. Callers check permissions; this file only reads.
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import {
  academicSessions,
  classArms,
  classes,
  instalmentPlans,
  invoiceLines,
  invoices,
  payments,
  pupils,
  schoolProfiles,
  terms,
  users,
  type Instalment,
  type PaymentStatus,
} from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { armDisplayName } from "@/features/setup/arm-label";
import { termName } from "@/features/setup/terms";
import { feeLinesNet, invoiceStatus, invoiceTotal, type InvoiceStatus, type LedgerLine } from "./ledger-calc";

export type PaymentRow = {
  id: string;
  reference: string;
  claimedAmount: number;
  confirmedAmount: number | null;
  transferDate: string;
  status: PaymentStatus;
  receiptNumber: string | null;
  note: string;
  recordedBy: string | null;
  recordedByName: string;
  recordedAt: Date;
  decidedByName: string;
  decidedAt: Date | null;
};

export type LineRow = LedgerLine & { adjustmentType: string | null; reason: string; allowInstalments: boolean };

export type InvoiceRow = {
  id: string;
  number: string;
  pupilId: string;
  pupilName: string;
  admissionNumber: string;
  className: string;
  // The pupil's class level today (for revenue by level); null when they have no class.
  level: string | null;
  familyId: string;
  termId: string;
  sessionId: string;
  termLabel: string;
  termOpensOn: string;
  issuedOn: string;
  dueOn: string;
  lines: LineRow[];
  payments: PaymentRow[];
  plan: Instalment[] | null;
  total: number;
  // Confirmed and not reversed.
  paid: number;
  balance: number;
  // Claimed, waiting for the Accountant or Director.
  awaiting: number;
  blockingTotal: number;
  status: InvoiceStatus;
};

export async function feeSettings(tx: TenantTx): Promise<{ weeks: number; dueDays: number; timeZone: string }> {
  const [row] = await tx
    .select({ weeks: schoolProfiles.feeBlockWeeks, dueDays: schoolProfiles.invoiceDueDays, timeZone: schoolProfiles.timeZone })
    .from(schoolProfiles);
  return row ?? { weeks: 6, dueDays: 14, timeZone: "Africa/Lagos" };
}

export function confirmedPayments(list: PaymentRow[]): { amount: number; on: string }[] {
  return list.filter((p) => p.status === "confirmed").map((p) => ({ amount: p.confirmedAmount ?? 0, on: p.transferDate }));
}

export async function loadInvoices(tx: TenantTx, where: SQL | undefined, today: string): Promise<InvoiceRow[]> {
  const heads = await tx
    .select({
      id: invoices.id,
      number: invoices.number,
      pupilId: invoices.pupilId,
      firstName: pupils.firstName,
      lastName: pupils.lastName,
      admissionNumber: pupils.admissionNumber,
      familyId: pupils.familyId,
      className: classes.name,
      level: classes.level,
      armName: classArms.name,
      termId: invoices.termId,
      sessionId: terms.sessionId,
      termNumber: terms.number,
      sessionName: academicSessions.name,
      termOpensOn: terms.opensOn,
      issuedOn: invoices.issuedOn,
      dueOn: invoices.dueOn,
    })
    .from(invoices)
    .innerJoin(pupils, eq(pupils.id, invoices.pupilId))
    .innerJoin(terms, eq(terms.id, invoices.termId))
    .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
    .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
    .leftJoin(classes, eq(classes.id, classArms.classId))
    .where(where)
    .orderBy(pupils.lastName, pupils.firstName, terms.opensOn);
  if (heads.length === 0) return [];
  const ids = heads.map((h) => h.id);

  const [lineRows, paymentRows, plans] = await Promise.all([
    // Lines issued together share a timestamp, so school fees first, then by name.
    tx
      .select()
      .from(invoiceLines)
      .where(inArray(invoiceLines.invoiceId, ids))
      .orderBy(invoiceLines.createdAt, desc(invoiceLines.blocksAccess), invoiceLines.name),
    tx.select().from(payments).where(inArray(payments.invoiceId, ids)).orderBy(payments.recordedAt),
    tx.select().from(instalmentPlans).where(inArray(instalmentPlans.invoiceId, ids)),
  ]);
  // Names only of the people who recorded or decided these payments (a large school has
  // 17,000 accounts; loading every name for each fees page was most of its time).
  const staffIds = [...new Set(paymentRows.flatMap((p) => [p.recordedBy, p.decidedBy]).filter((id): id is string => Boolean(id)))];
  const people = staffIds.length ? await tx.select({ id: users.id, name: users.fullName }).from(users).where(inArray(users.id, staffIds)) : [];
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  // Grouped once by invoice: a large school issues 12,000 invoices a term, and filtering every
  // line and payment again for each invoice took seconds.
  const linesOf = groupBy(lineRows, (l) => l.invoiceId);
  const paymentsOf = groupBy(paymentRows, (p) => p.invoiceId);
  const planOf = new Map(plans.map((p) => [p.invoiceId, p.instalments]));

  return heads.map((h) => {
    const lines: LineRow[] = (linesOf.get(h.id) ?? [])
      .map((l) => ({
        id: l.id,
        kind: l.kind,
        name: l.name,
        amount: l.amount,
        blocksAccess: l.blocksAccess,
        adjustsLineId: l.adjustsLineId,
        adjustmentType: l.adjustmentType,
        reason: l.reason,
        allowInstalments: l.allowInstalments,
      }));
    const list: PaymentRow[] = (paymentsOf.get(h.id) ?? [])
      .map((p) => ({
        id: p.id,
        reference: p.reference,
        claimedAmount: p.claimedAmount,
        confirmedAmount: p.confirmedAmount,
        transferDate: p.transferDate,
        status: p.status,
        receiptNumber: p.receiptNumber,
        note: p.note,
        recordedBy: p.recordedBy,
        recordedByName: (p.recordedBy && nameOf.get(p.recordedBy)) || "Removed user",
        recordedAt: p.recordedAt,
        decidedByName: (p.decidedBy && nameOf.get(p.decidedBy)) || "",
        decidedAt: p.decidedAt,
      }));
    const total = invoiceTotal(lines);
    const paid = confirmedPayments(list).reduce((sum, p) => sum + p.amount, 0);
    const blockingTotal = feeLinesNet(lines)
      .filter((l) => l.blocksAccess)
      .reduce((sum, l) => sum + l.due, 0);
    return {
      id: h.id,
      number: h.number,
      pupilId: h.pupilId,
      pupilName: `${h.firstName} ${h.lastName}`,
      admissionNumber: h.admissionNumber,
      className: h.className && h.armName ? armDisplayName(h.className, h.armName) : "No class",
      level: h.level ?? null,
      familyId: h.familyId,
      termId: h.termId,
      sessionId: h.sessionId,
      termLabel: `${h.sessionName} · ${termName(h.termNumber)}`,
      termOpensOn: h.termOpensOn,
      issuedOn: h.issuedOn,
      dueOn: h.dueOn,
      lines,
      payments: list,
      plan: planOf.get(h.id) ?? null,
      total,
      paid,
      balance: Math.max(0, total - paid),
      awaiting: list.filter((p) => p.status === "claimed").reduce((sum, p) => sum + p.claimedAmount, 0),
      blockingTotal,
      status: invoiceStatus(total, paid, h.dueOn, today),
    };
  });
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

export async function loadInvoice(tx: TenantTx, invoiceId: string, today: string): Promise<InvoiceRow | null> {
  const [row] = await loadInvoices(tx, and(eq(invoices.id, invoiceId)), today);
  return row ?? null;
}
