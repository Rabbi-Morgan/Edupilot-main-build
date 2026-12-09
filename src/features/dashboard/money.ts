// Fee numbers for the home dashboards (Figma A01 Director "Fees collected", Accountant tiles,
// payments awaiting confirmation and "Term revenue"). Reuses the fees overview (S9), so the
// home and /fees always agree.
import { eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, pupils } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { mayOpenInvoices } from "@/features/fees/access";
import { getFeesOverview, type ClaimRow, type Totals } from "@/features/fees/invoices";
import type { Actor } from "@/features/permissions/actor";
import { LEVELS, levelLabel } from "@/features/setup/levels";

export type LevelRevenue = { level: string; label: string; billed: number; collected: number; outstanding: number };

export type FeeSummary = {
  termLabel: string;
  // Only for "View fees and revenue" (Director, Accountant); the office sees claims only.
  totals: Totals | null;
  claims: ClaimRow[];
  claimsTotal: number;
  byLevel: LevelRevenue[] | null;
};

export async function feeSummary(actor: Actor, now = new Date(), db: Db = getDb()): Promise<FeeSummary | null> {
  if (!mayOpenInvoices(actor)) return null;
  const overview = await getFeesOverview(actor, undefined, now, db);
  const claims = overview.toConfirm;
  let byLevel: LevelRevenue[] | null = null;
  if (overview.termTotals) {
    // The fees overview knows each invoice's pupil; their class level groups the revenue
    // (Figma "Term revenue" by class group; levels are the groups every school has).
    const pupilIds = [...new Set(overview.invoices.map((i) => i.pupilId))];
    const levels = await withSchool(
      actor.schoolId,
      async (tx) =>
        pupilIds.length
          ? tx
              .select({ id: pupils.id, level: classes.level })
              .from(pupils)
              .innerJoin(classArms, eq(classArms.id, pupils.classArmId))
              .innerJoin(classes, eq(classes.id, classArms.classId))
              .where(inArray(pupils.id, pupilIds))
          : [],
      db,
    );
    const levelOf = new Map(levels.map((l) => [l.id, l.level]));
    const sums = new Map<string, LevelRevenue>();
    for (const invoice of overview.invoices) {
      const level = levelOf.get(invoice.pupilId) ?? "none";
      const row = sums.get(level) ?? { level, label: level === "none" ? "No class" : levelLabel(level), billed: 0, collected: 0, outstanding: 0 };
      row.billed += invoice.total;
      row.collected += invoice.paid;
      row.outstanding += invoice.total - invoice.paid;
      sums.set(level, row);
    }
    const order = [...LEVELS.map((l) => l.key as string), "none"];
    byLevel = [...sums.values()].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  }
  return {
    termLabel: overview.term.label,
    totals: overview.termTotals,
    claims,
    claimsTotal: claims.reduce((sum, c) => sum + c.claimedAmount, 0),
    byLevel,
  };
}
