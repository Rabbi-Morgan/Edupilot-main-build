// Small pure rules for the home dashboards (Figma A01 Home, S13). No database here, so they are
// easy to test and to change.
import type { MessageStatus } from "@/db/schema";
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import { can, type Actor } from "@/features/permissions/actor";

// Which set of four tiles a person's home leads with. A person with several roles gets the
// tiles of their most senior role; the teaching tables are added below for anyone who teaches
// (owner's choice: combine by permission).
export type HomeKind = "director" | "accountant" | "administrator" | "administration" | "class_teacher" | "subject_teacher" | "basic";

export function homeKind(actor: Actor): HomeKind {
  if (can(actor, "results.approve")) return "director";
  if (can(actor, "fees.view")) return "accountant";
  if (can(actor, "results.edit_any")) return "administrator";
  if (can(actor, "attendance.view")) return "administration";
  if (can(actor, "attendance.take")) return "class_teacher";
  if (can(actor, "scores.enter")) return "subject_teacher";
  return "basic";
}

// "Good morning" before noon, "Good afternoon" until five, then "Good evening". `time` is the
// school's clock ("07:52"), never the server's.
export function greeting(time: string): string {
  const hour = Number(time.slice(0, 2));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const long = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// "Monday 7 December 2026" (Figma A01 subtitle).
export function longDate(isoDay: string): string {
  return long.format(new Date(`${isoDay}T00:00:00Z`)).replace(",", "");
}

// Whole percent, or one decimal under 100 ("94.8%"). Nothing to divide by: null.
export function percentOf(part: number, whole: number): string | null {
  if (whole <= 0) return null;
  const value = (part / whole) * 100;
  if (value >= 100) return "100%";
  return `${Math.round(value * 10) / 10}%`;
}

// The caring-message chip on absentee rows (Figma A01 Administrator: "Not sent", "Sent 11:05").
export function noticeChip(notice: { status: MessageStatus; time: string } | undefined): { label: string; tone: ChipTone } {
  if (!notice) return { label: "Not sent", tone: "warning" };
  if (notice.status === "sent") return { label: notice.time ? `Sent ${notice.time}` : "Sent", tone: "success" };
  if (notice.status === "failed") return { label: "Failed", tone: "danger" };
  if (notice.status === "skipped") return { label: "No contact", tone: "neutral" };
  return { label: "Waiting to send", tone: "info" };
}

// "1 item", "3 items".
export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}
