// Zone fees and the bus fee on invoices (brief 17: "bus fee is priced per zone"; Figma A12.d5).
// Role matrix A12: Director, Administration and Accountant set zone fees ("Set zone fees"); the
// Administrator never handles fees. A new fee applies to new invoices only: issued invoices
// keep their copy of the amount, like every other fee item (S9).
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { routeStops, schoolProfiles, transportAssignments, transportZones } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { naira } from "@/features/fees/money";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { billsForTerm, busLineName, MID_TERM_RULES, type MidTermRule } from "./rules";

export async function saveZoneFee(actor: Actor, zoneId: string, amountText: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.fees");
  const text = amountText.replace(/[₦,\s]/g, "");
  if (!/^\d+$/.test(text)) throw new InputError("Enter the fee per term in whole naira, like 85000. Enter 0 for a free zone.");
  const fee = Number(text);
  if (fee > 10_000_000) throw new InputError("That zone fee looks too large.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [zone] = await tx.select().from(transportZones).where(eq(transportZones.id, zoneId));
      if (!zone) throw new InputError("That zone was not found.");
      if (zone.feePerTerm === fee) return;
      await tx.update(transportZones).set({ feePerTerm: fee, updatedAt: new Date() }).where(eq(transportZones.id, zoneId));
      await auditAs(tx, actor, {
        action: "zone.fee_changed",
        summary: `${zone.name} bus fee: ${naira(zone.feePerTerm)} → ${naira(fee)} per term`,
        recordType: "zone",
        recordId: zone.id,
        recordLabel: zone.name,
        oldValue: { feePerTerm: zone.feePerTerm },
        newValue: { feePerTerm: fee },
      });
    },
    db,
  );
}

export async function midTermRule(tx: TenantTx): Promise<MidTermRule> {
  const [row] = await tx.select({ rule: schoolProfiles.busMidTermRule }).from(schoolProfiles);
  return row?.rule ?? "full_term";
}

export async function getMidTermRule(actor: Actor, db: Db = getDb()): Promise<MidTermRule> {
  return withSchool(actor.schoolId, (tx) => midTermRule(tx), db);
}

export async function saveMidTermRule(actor: Actor, value: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.fees");
  const rule = MID_TERM_RULES.find((r) => r.value === value);
  if (!rule) throw new InputError("Choose how a pupil who joins mid-term is billed.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const old = await midTermRule(tx);
      if (old === rule.value) return;
      await tx.update(schoolProfiles).set({ busMidTermRule: rule.value, updatedAt: new Date() });
      await auditAs(tx, actor, {
        action: "transport.mid_term_rule_changed",
        summary: `Mid-term bus fee rule: ${rule.label}`,
        recordType: "school_profile",
        oldValue: { busMidTermRule: old },
        newValue: { busMidTermRule: rule.value },
      });
    },
    db,
  );
}

export type BusLine = { name: string; amount: number };

// The bus fee line each pupil gets on this term's invoice (S9 issueInvoices calls this inside
// its own transaction). Free zones add no line. Bus fees never count toward the fee block
// (brief 14.3: only school fees do).
export async function busLinesForTerm(tx: TenantTx, term: { opensOn: string; closesOn: string }, pupilIds: string[]): Promise<Map<string, BusLine>> {
  if (pupilIds.length === 0) return new Map();
  const rule = await midTermRule(tx);
  const rows = await tx
    .select({
      pupilId: transportAssignments.pupilId,
      status: transportAssignments.status,
      effectiveOn: transportAssignments.effectiveOn,
      endedOn: transportAssignments.endedOn,
      zoneName: transportZones.name,
      fee: transportZones.feePerTerm,
    })
    .from(transportAssignments)
    .innerJoin(routeStops, eq(routeStops.id, transportAssignments.stopId))
    .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
    .where(and(inArray(transportAssignments.pupilId, pupilIds), eq(transportAssignments.status, "active")));
  const lines = new Map<string, BusLine>();
  for (const row of rows) {
    if (row.fee <= 0 || !billsForTerm(row, term, rule)) continue;
    lines.set(row.pupilId, { name: busLineName(row.zoneName), amount: row.fee });
  }
  return lines;
}
