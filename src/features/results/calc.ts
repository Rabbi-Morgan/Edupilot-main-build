// The sums behind results (plan S7: "totals match a hand calculation"). Plain functions with no
// database, so they are easy to test and to check by hand.
//   Total = the sum of the component marks (the components add up to 100, so it is a percentage).
//   Grade = the band the total falls in (bands cover 0–100 with no gaps).
//   Class average = the mean of the pupils' totals, one decimal. Pupils are never ranked.
import type { SchemeBand, SchemeComponent } from "@/db/schema";

// Marks are whole or half marks (e.g. 12.5): what teachers write on scripts.
export function isMark(value: number, max: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= max && Number.isInteger(value * 2);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// Null until every component has a mark: a half-entered pupil has no total yet.
export function totalOf(marks: Record<string, number>, components: SchemeComponent[]): number | null {
  if (components.length === 0) return null;
  let total = 0;
  for (const c of components) {
    const mark = marks[c.key];
    if (typeof mark !== "number") return null;
    total += mark;
  }
  return round1(total);
}

export function bandFor(total: number | null, bands: SchemeBand[]): SchemeBand | null {
  if (total === null) return null;
  // Bands are whole numbers (A 70–100, B 60–69): 69.5 belongs to B, so compare the whole part.
  const whole = Math.floor(total);
  return bands.find((b) => whole >= b.min && whole <= b.max) ?? null;
}

export function averageOf(totals: (number | null)[]): number | null {
  const done = totals.filter((t): t is number => t !== null);
  if (done.length === 0) return null;
  return round1(done.reduce((sum, t) => sum + t, 0) / done.length);
}
