// Naira amounts. Stored as whole naira (integers); shown as "₦185,000" (Figma A08).
import { InputError } from "@/lib/input-error";

export function naira(amount: number): string {
  const sign = amount < 0 ? "−" : "";
  return `${sign}₦${Math.abs(amount).toLocaleString("en-NG")}`;
}

// "₦64.2m" for the dashboard tiles (Figma A08 "Billed this term").
export function nairaShort(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}m`;
  return naira(amount);
}

// What people type: "185000", "185,000", "₦185,000". Whole naira only.
export function parseAmount(input: string, label = "the amount"): number {
  const text = input.replace(/[₦,\s]/g, "");
  if (!/^\d+$/.test(text)) throw new InputError(`Enter ${label} in whole naira, like 185000.`);
  const amount = Number(text);
  if (amount <= 0) throw new InputError(`Enter ${label} above zero.`);
  if (amount > 100_000_000) throw new InputError(`${label[0].toUpperCase()}${label.slice(1)} looks too large.`);
  return amount;
}

// Adds whole days to "YYYY-MM-DD".
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
