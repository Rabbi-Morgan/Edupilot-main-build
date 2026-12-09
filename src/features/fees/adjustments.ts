// Changes to an issued invoice, each with a reason and an audit record (brief 14.1, 14.3):
//   - adjustments (discount, scholarship, waiver, late fee, credit): "View fees and revenue";
//   - instalment plans: "View fees and revenue" (Accountant, Director approve them);
//   - fee block overrides: "Override the fee block" (Administration, Accountant, Director).
// Nothing here is edited or deleted later: a new adjustment or plan is added instead.
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { feeBlockOverrides, instalmentPlans, invoiceLines, pupils, type AdjustmentType, type Instalment } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { feeToday } from "./block";
import { feeLinesNet } from "./ledger-calc";
import { loadInvoice } from "./ledger";
import { naira, parseAmount } from "./money";

export const ADJUSTMENT_TYPES: { value: AdjustmentType; label: string; adds: boolean }[] = [
  { value: "discount", label: "Discount", adds: false },
  { value: "scholarship", label: "Scholarship", adds: false },
  { value: "waiver", label: "Waiver", adds: false },
  { value: "credit", label: "Credit", adds: false },
  { value: "late_fee", label: "Late fee", adds: true },
];

export function adjustmentLabel(type: string | null): string {
  return ADJUSTMENT_TYPES.find((t) => t.value === type)?.label ?? "Adjustment";
}

export async function addAdjustment(
  actor: Actor,
  input: { invoiceId: string; lineId: string; type: string; amount: string; reason: string },
  now = new Date(),
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "fees.view");
  const type = ADJUSTMENT_TYPES.find((t) => t.value === input.type);
  if (!type) throw new InputError("Choose the kind of adjustment.");
  const amount = parseAmount(input.amount);
  const reason = input.reason.trim();
  if (!reason) throw new InputError("Enter the reason for the adjustment. It is kept in the audit log.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      const invoice = await loadInvoice(tx, input.invoiceId, today);
      if (!invoice) throw new InputError("That invoice was not found.");
      const line = feeLinesNet(invoice.lines).find((l) => l.id === input.lineId);
      if (!line) throw new InputError("Choose the fee line the adjustment applies to.");
      const signed = type.adds ? amount : -amount;
      if (!type.adds && amount > line.due) throw new InputError(`${line.name} has only ${naira(line.due)} left to reduce.`);
      if (invoice.total + signed < invoice.paid) throw new InputError("This would leave the invoice below what has already been paid.");
      const original = invoice.lines.find((l) => l.id === line.id)!;
      await tx.insert(invoiceLines).values({
        schoolId: actor.schoolId,
        invoiceId: invoice.id,
        kind: "adjustment",
        name: `${type.label} · ${line.name}`,
        amount: signed,
        blocksAccess: original.blocksAccess,
        adjustmentType: type.value,
        adjustsLineId: line.id,
        reason,
        createdBy: actor.userId,
      });
      await auditAs(tx, actor, {
        action: "invoice.adjusted",
        summary: `${type.label} of ${naira(amount)} on ${line.name} for ${invoice.pupilName} (${invoice.number})`,
        recordType: "invoice",
        recordId: invoice.id,
        recordLabel: invoice.number,
        oldValue: { total: invoice.total },
        newValue: { total: invoice.total + signed, type: type.value, amount: signed, reason },
      });
    },
    db,
  );
}

export async function setInstalmentPlan(
  actor: Actor,
  input: { invoiceId: string; dates: string[]; amounts: string[] },
  now = new Date(),
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "fees.view");
  const rows: Instalment[] = [];
  input.dates.forEach((dateText, i) => {
    const amountText = input.amounts[i] ?? "";
    if (!dateText.trim() && !amountText.trim()) return;
    const dueOn = parseDate(dateText);
    if (!dueOn) throw new InputError(`Enter the due date of instalment ${i + 1}.`);
    rows.push({ dueOn, amount: parseAmount(amountText, `the amount of instalment ${i + 1}`) });
  });
  if (rows.length < 2) throw new InputError("An instalment plan needs at least two instalments.");
  rows.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      const invoice = await loadInvoice(tx, input.invoiceId, today);
      if (!invoice) throw new InputError("That invoice was not found.");
      if (!invoice.lines.some((l) => l.kind === "fee" && l.allowInstalments)) {
        throw new InputError("None of this invoice's fee items allow instalments (Fees → Fee items → Payment plan).");
      }
      const sum = rows.reduce((total, r) => total + r.amount, 0);
      if (sum !== invoice.total) throw new InputError(`The instalments add up to ${naira(sum)}; they must add up to the invoice total, ${naira(invoice.total)}.`);
      await tx
        .insert(instalmentPlans)
        .values({ invoiceId: invoice.id, schoolId: actor.schoolId, instalments: rows, approvedBy: actor.userId, approvedAt: now })
        .onConflictDoUpdate({ target: instalmentPlans.invoiceId, set: { instalments: rows, approvedBy: actor.userId, approvedAt: now } });
      await auditAs(tx, actor, {
        action: "instalment_plan.approved",
        summary: `Approved an instalment plan of ${rows.length} payments for ${invoice.pupilName} (${invoice.number})`,
        recordType: "invoice",
        recordId: invoice.id,
        recordLabel: invoice.number,
        oldValue: invoice.plan,
        newValue: rows,
      });
    },
    db,
  );
}

export async function overrideFeeBlock(
  actor: Actor,
  input: { pupilId: string; reason: string; expiresOn: string },
  now = new Date(),
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "fees.override");
  const reason = input.reason.trim();
  if (!reason) throw new InputError("Enter the reason for lifting the block. It is kept in the audit log.");
  const expiresOn = input.expiresOn.trim() ? parseDate(input.expiresOn) : null;
  if (input.expiresOn.trim() && !expiresOn) throw new InputError("Enter the last day of the override as a date, or leave it empty.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      if (expiresOn && expiresOn < today) throw new InputError("The last day of the override has already passed.");
      const [pupil] = await tx.select({ firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, input.pupilId));
      if (!pupil) throw new InputError("That pupil was not found.");
      const name = `${pupil.firstName} ${pupil.lastName}`;
      const [row] = await tx
        .insert(feeBlockOverrides)
        .values({ schoolId: actor.schoolId, pupilId: input.pupilId, reason, expiresOn, createdBy: actor.userId })
        .returning({ id: feeBlockOverrides.id });
      await auditAs(tx, actor, {
        action: "fee_block.overridden",
        summary: `Lifted the fee block for ${name}${expiresOn ? ` until ${formatDay(expiresOn)}` : ""}`,
        recordType: "pupil",
        recordId: input.pupilId,
        recordLabel: name,
        oldValue: { blocked: true },
        newValue: { blocked: false, reason, expiresOn, overrideId: row.id },
      });
    },
    db,
  );
}
