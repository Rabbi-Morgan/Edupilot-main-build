// Chip colours for result statuses (Figma A07.2, A07.8).
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import type { ClassStatus } from "../approval";
import type { SheetStatus } from "../sheets";

export const SHEET_TONE: Record<SheetStatus, ChipTone> = {
  not_started: "neutral",
  draft: "warning",
  submitted: "info",
  approved: "success",
};

export const CLASS_TONE: Record<ClassStatus, ChipTone> = {
  approved: "success",
  ready: "info",
  missing: "warning",
  not_started: "neutral",
};

export const HISTORY_LABEL = { submitted: "Submitted", approved: "Approved", reopened: "Reopened", edited: "Edited" } as const;

export const HISTORY_TONE: Record<keyof typeof HISTORY_LABEL, ChipTone> = {
  submitted: "info",
  approved: "success",
  reopened: "warning",
  edited: "warning",
};
