// Fee items (Figma A08.4) and the two fee settings. Seeing the list: "Set up fee items" or
// "View fees and revenue". Changing: "Set up fee items" (Administration, Director, Accountant).
// Invoices already issued keep their own copy, so editing an item changes new invoices only.
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classes, feeItems, pupils, schoolProfiles, type FeeAppliesTo, type FeeItem, type FeeSchedule } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isLevel, levelLabel } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";
import { assertFeeItems } from "./access";
import { feeSettings } from "./ledger";
import { parseAmount } from "./money";

export const APPLIES_TO: { value: FeeAppliesTo; label: string }[] = [
  { value: "all", label: "All pupils" },
  { value: "levels", label: "Chosen levels" },
  { value: "classes", label: "Chosen classes" },
  { value: "pupils", label: "Chosen pupils (optional items)" },
];

export const SCHEDULES: { value: FeeSchedule; label: string }[] = [
  { value: "term", label: "Each term" },
  { value: "session", label: "Once a session" },
  { value: "once", label: "Once per pupil" },
];

export type FeeItemRow = FeeItem & { appliesToLabel: string; scheduleLabel: string };

// Plain words for the "Applies to" column, e.g. "Primary, Junior secondary" or "3 pupils".
function appliesToLabel(item: FeeItem, classNames: Map<string, string>): string {
  if (item.appliesTo === "all") return "All pupils";
  if (item.appliesTo === "levels") return item.targets.map(levelLabel).join(", ");
  if (item.appliesTo === "classes") return item.targets.map((id) => classNames.get(id) ?? "Removed class").join(", ");
  return item.targets.length === 1 ? "1 pupil" : `${item.targets.length} pupils`;
}

async function classNameMap(tx: TenantTx) {
  return new Map((await tx.select({ id: classes.id, name: classes.name }).from(classes)).map((c) => [c.id, c.name]));
}

export async function listFeeItems(actor: Actor, db: Db = getDb()): Promise<FeeItemRow[]> {
  assertFeeItems(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [rows, names] = await Promise.all([tx.select().from(feeItems).orderBy(feeItems.name, feeItems.amount), classNameMap(tx)]);
      return rows.map((r) => ({
        ...r,
        appliesToLabel: appliesToLabel(r, names),
        scheduleLabel: SCHEDULES.find((s) => s.value === r.schedule)?.label ?? r.schedule,
      }));
    },
    db,
  );
}

// The item and the form's choices. Pupil targets come back as School IDs, as they were typed.
export async function getFeeItemForm(actor: Actor, id: string | null, db: Db = getDb()) {
  assertCan(actor, "fees.items");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const classList = await tx.select({ id: classes.id, name: classes.name, level: classes.level }).from(classes).orderBy(classes.name);
      if (!id) return { item: null, pupilIds: "", classes: classList };
      const [item] = await tx.select().from(feeItems).where(eq(feeItems.id, id));
      if (!item) return null;
      let pupilIds = "";
      if (item.appliesTo === "pupils" && item.targets.length) {
        const rows = await tx.select({ n: pupils.admissionNumber }).from(pupils).where(inArray(pupils.id, item.targets));
        pupilIds = rows.map((r) => r.n).join("\n");
      }
      return { item, pupilIds, classes: classList };
    },
    db,
  );
}

export type FeeItemInput = {
  name: string;
  category: string;
  amount: string;
  blocksAccess: boolean;
  appliesTo: string;
  levels: string[];
  classIds: string[];
  pupilIds: string;
  schedule: string;
  allowInstalments: boolean;
  status: string;
};

async function cleanItem(tx: TenantTx, input: FeeItemInput) {
  const name = input.name.trim();
  if (!name) throw new InputError("Enter the fee item's name, like School fees.");
  const appliesTo = APPLIES_TO.find((a) => a.value === input.appliesTo)?.value;
  if (!appliesTo) throw new InputError("Choose who the item applies to.");
  const schedule = SCHEDULES.find((s) => s.value === input.schedule)?.value;
  if (!schedule) throw new InputError("Choose how often it is billed.");
  let targets: string[] = [];
  if (appliesTo === "levels") {
    targets = input.levels.filter(isLevel);
    if (!targets.length) throw new InputError("Tick at least one level.");
  } else if (appliesTo === "classes") {
    const known = await tx.select({ id: classes.id }).from(classes);
    targets = input.classIds.filter((id) => known.some((k) => k.id === id));
    if (!targets.length) throw new InputError("Tick at least one class.");
  } else if (appliesTo === "pupils") {
    const numbers = [...new Set(input.pupilIds.split(/[\s,;]+/).map((n) => n.trim()).filter(Boolean))];
    if (!numbers.length) throw new InputError("Enter the School IDs of the pupils this item applies to.");
    const found = await tx.select({ id: pupils.id, n: pupils.admissionNumber }).from(pupils).where(inArray(pupils.admissionNumber, numbers));
    const missing = numbers.filter((n) => !found.some((f) => f.n === n));
    if (missing.length) throw new InputError(`No pupil has the School ID ${missing.join(", ")}.`);
    targets = found.map((f) => f.id);
  }
  return {
    name,
    category: input.category.trim(),
    amount: parseAmount(input.amount),
    blocksAccess: input.blocksAccess,
    appliesTo,
    targets,
    schedule,
    allowInstalments: input.allowInstalments,
    status: input.status === "draft" ? ("draft" as const) : ("active" as const),
  };
}

export async function saveFeeItem(actor: Actor, id: string | null, input: FeeItemInput, db: Db = getDb()): Promise<string> {
  assertCan(actor, "fees.items");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const next = await cleanItem(tx, input);
      if (!id) {
        const [row] = await tx
          .insert(feeItems)
          .values({ schoolId: actor.schoolId, ...next, updatedBy: actor.userId })
          .returning({ id: feeItems.id });
        await auditAs(tx, actor, {
          action: "fee_item.created",
          summary: `Added the fee item “${next.name}”`,
          recordType: "fee_item",
          recordId: row.id,
          recordLabel: next.name,
          newValue: next,
        });
        return row.id;
      }
      const [before] = await tx.select().from(feeItems).where(eq(feeItems.id, id));
      if (!before) throw new InputError("That fee item was not found.");
      await tx
        .update(feeItems)
        .set({ ...next, updatedBy: actor.userId, updatedAt: new Date() })
        .where(and(eq(feeItems.id, id)));
      await auditAs(tx, actor, {
        action: "fee_item.changed",
        summary: `Changed the fee item “${next.name}”`,
        recordType: "fee_item",
        recordId: id,
        recordLabel: next.name,
        oldValue: {
          name: before.name,
          category: before.category,
          amount: before.amount,
          blocksAccess: before.blocksAccess,
          appliesTo: before.appliesTo,
          targets: before.targets,
          schedule: before.schedule,
          allowInstalments: before.allowInstalments,
          status: before.status,
        },
        newValue: next,
      });
      return id;
    },
    db,
  );
}

export async function getFeeSettings(actor: Actor, db: Db = getDb()) {
  assertFeeItems(actor);
  return withSchool(actor.schoolId, feeSettings, db);
}

export async function saveFeeSettings(actor: Actor, input: { weeks: string; dueDays: string }, db: Db = getDb()): Promise<void> {
  assertCan(actor, "fees.items");
  const weeks = Number(input.weeks);
  const dueDays = Number(input.dueDays);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 20) throw new InputError("Enter the weeks before the fee block as a number from 1 to 20.");
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 120) throw new InputError("Enter the days until an invoice is due as a number from 0 to 120.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await feeSettings(tx);
      if (before.weeks === weeks && before.dueDays === dueDays) return;
      await tx.update(schoolProfiles).set({ feeBlockWeeks: weeks, invoiceDueDays: dueDays, updatedAt: new Date() });
      await auditAs(tx, actor, {
        action: "fee_settings.changed",
        summary: "Changed the fee settings",
        recordType: "fee_settings",
        oldValue: { weeks: before.weeks, dueDays: before.dueDays },
        newValue: { weeks, dueDays },
      });
    },
    db,
  );
}

// Does this item bill this pupil? Used when invoices are issued.
export function itemApplies(item: FeeItem, pupil: { id: string; classId: string | null; level: string | null }): boolean {
  if (item.appliesTo === "all") return true;
  if (item.appliesTo === "levels") return pupil.level !== null && item.targets.includes(pupil.level);
  if (item.appliesTo === "classes") return pupil.classId !== null && item.targets.includes(pupil.classId);
  return item.targets.includes(pupil.id);
}
