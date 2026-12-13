// Who is under the fee block today (rule in block-rule.ts). Read when results are opened
// (report cards now; the parent portal and result links in S11), so a confirmed payment lifts
// the block at once: nothing is stored, it is worked out each time.
import { desc, inArray } from "drizzle-orm";
import { feeBlockOverrides, invoices, users } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { schoolClock } from "@/features/attendance/clock";
import { blockStartsOn, blockingUnpaid, invoiceBlocks, overrideInForce, planOnSchedule } from "./block-rule";
import { confirmedPayments, feeSettings, loadInvoices, type InvoiceRow } from "./ledger";
import { readFeatures } from "@/features/school-features/read";

export type OverrideRow = { id: string; pupilId: string; reason: string; expiresOn: string | null; createdByName: string; createdAt: Date };

export async function overridesFor(tx: TenantTx, pupilIds: string[]): Promise<OverrideRow[]> {
  if (pupilIds.length === 0) return [];
  const [rows, people] = await Promise.all([
    tx.select().from(feeBlockOverrides).where(inArray(feeBlockOverrides.pupilId, pupilIds)).orderBy(desc(feeBlockOverrides.createdAt)),
    tx.select({ id: users.id, name: users.fullName }).from(users),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  return rows.map((r) => ({
    id: r.id,
    pupilId: r.pupilId,
    reason: r.reason,
    expiresOn: r.expiresOn,
    createdByName: (r.createdBy && nameOf.get(r.createdBy)) || "Removed user",
    createdAt: r.createdAt,
  }));
}

export function toBlockInvoice(invoice: InvoiceRow) {
  return { termOpensOn: invoice.termOpensOn, blockingTotal: invoice.blockingTotal, paid: confirmedPayments(invoice.payments), plan: invoice.plan };
}

// The fee block picture for one invoice, for the banner on the invoice page.
export function invoiceBlockInfo(invoice: InvoiceRow, weeks: number, today: string) {
  const block = toBlockInvoice(invoice);
  return {
    startsOn: blockStartsOn(invoice.termOpensOn, weeks),
    unpaid: blockingUnpaid(block),
    planOnSchedule: invoice.plan ? planOnSchedule(invoice.plan, block.paid, today) : null,
    blocks: invoiceBlocks(block, today, weeks),
  };
}

// The school's "today" for fee rules.
export async function feeToday(tx: TenantTx, now: Date): Promise<{ today: string; weeks: number; dueDays: number }> {
  const settings = await feeSettings(tx);
  return { today: schoolClock(now, settings.timeZone).day, weeks: settings.weeks, dueDays: settings.dueDays };
}

// The pupils (of those given) whose results parents cannot see today, with the unpaid school
// fees. Pass null for every pupil at the school.
export async function blockedPupils(tx: TenantTx, pupilIds: string[] | null, now = new Date()): Promise<Map<string, number>> {
  if (pupilIds && pupilIds.length === 0) return new Map();
  // A school whose fees module is switched off (Platform Console, Figma P01.8) has no fee block.
  if (!(await readFeatures(tx)).fees) return new Map();
  const { today, weeks } = await feeToday(tx, now);
  const list = await loadInvoices(tx, pupilIds ? inArray(invoices.pupilId, pupilIds) : undefined, today);
  return blockedFrom(tx, list, today, weeks);
}

// The same from invoices already loaded (the fees overview loads every invoice once and
// reuses them here, instead of loading 12,000 invoices twice).
export async function blockedFrom(tx: TenantTx, list: InvoiceRow[], today: string, weeks: number): Promise<Map<string, number>> {
  const owing = new Map<string, number>();
  for (const invoice of list) {
    const block = toBlockInvoice(invoice);
    if (invoiceBlocks(block, today, weeks)) {
      owing.set(invoice.pupilId, (owing.get(invoice.pupilId) ?? 0) + blockingUnpaid(block));
    }
  }
  if (owing.size === 0) return owing;
  const overrides = await overridesFor(tx, [...owing.keys()]);
  const overridden = new Set(overrides.filter((o) => overrideInForce(o, today)).map((o) => o.pupilId));
  for (const pupilId of overridden) owing.delete(pupilId);
  return owing;
}

// For the parent portal and result links (S11): may this pupil's results be shown to a parent?
// Staff never call this: staff access is never blocked.
export async function resultsHiddenFromParents(tx: TenantTx, pupilId: string, now = new Date()): Promise<boolean> {
  return (await blockedPupils(tx, [pupilId], now)).has(pupilId);
}
