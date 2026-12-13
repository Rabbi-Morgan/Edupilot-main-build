// S25 erasure rules with no database (Figma P06, P06.m): the four steps and when step 4 unlocks.
import type { PlatformErasure } from "@/db/schema";

export const HOLD_DAYS = 14;
// The nightly backup is kept 30 days (.github/workflows/backup.yml): after that no backup holds
// the erased school.
export const BACKUP_KEEP_DAYS = 30;
// Under the 3 MB server-action limit (next.config.ts), with room for the form around it.
export const LETTER_MAX_BYTES = 2 * 1024 * 1024;

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type StepState = "done" | "in_progress" | "locked" | "cancelled";
export type ErasureSteps = { request: StepState; export: StepState; hold: StepState; erase: StepState };

type Facts = Pick<PlatformErasure, "status" | "holdEndsOn" | "finalExportReadyAt">;

export function holdOver(e: Pick<PlatformErasure, "holdEndsOn">, today: string): boolean {
  return today >= e.holdEndsOn;
}

// Step 4 unlocks when the hold has ended and the final export is ready.
export function mayErase(e: Facts, today: string): boolean {
  return e.status === "hold" && holdOver(e, today) && !!e.finalExportReadyAt;
}

export function erasureSteps(e: Facts, today: string): ErasureSteps {
  if (e.status === "erased") return { request: "done", export: "done", hold: "done", erase: "done" };
  if (e.status === "cancelled") return { request: "done", export: e.finalExportReadyAt ? "done" : "cancelled", hold: "cancelled", erase: "cancelled" };
  return {
    request: "done",
    export: e.finalExportReadyAt ? "done" : "in_progress",
    hold: holdOver(e, today) ? "done" : "in_progress",
    erase: mayErase(e, today) ? "in_progress" : "locked",
  };
}

// The stage shown in the P06 table.
export function erasureStage(e: Facts, today: string): string {
  if (e.status === "erased") return "Erased";
  if (e.status === "cancelled") return "Cancelled";
  if (!e.finalExportReadyAt) return "Final export";
  return holdOver(e, today) ? "Ready to erase" : "Hold period";
}

// What the letter is, from its first bytes (a renamed file cannot pretend).
export function letterType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export function certificateNumber(year: number, n: number): string {
  return `ERA-${year}-${String(n).padStart(4, "0")}`;
}

export function sameName(typed: string, name: string): boolean {
  const tidy = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return tidy(typed) === tidy(name);
}
