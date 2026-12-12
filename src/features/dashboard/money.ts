// Fee numbers for the home dashboards (Figma A01 Director "Fees collected", Accountant tiles,
// payments awaiting confirmation and "Term revenue"). Uses the fees overview's own rules
// (getFeesHomeSummary, S9), so the home and /fees always agree.
import { getDb, type Db } from "@/db/client";
import { mayOpenInvoices } from "@/features/fees/access";
import { getFeesHomeSummary, type ClaimRow, type Totals } from "@/features/fees/invoices";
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
  const overview = await getFeesHomeSummary(actor, now, db);
  const claims = overview.toConfirm;
  let byLevel: LevelRevenue[] | null = null;
  if (overview.termTotals) {
    // Each invoice carries its pupil's class level (Figma "Term revenue" by class group; levels
    // are the groups every school has).
    const sums = new Map<string, LevelRevenue>();
    for (const invoice of overview.invoices) {
      const level = invoice.level ?? "none";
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
