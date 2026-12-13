// Status chip words and tones for a school (Figma P01 Licence column, P01.m1).
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import type { SchoolStatus } from "@/db/schema";

export const SCHOOL_STATUS: Record<SchoolStatus, { label: string; tone: ChipTone }> = {
  active: { label: "Active", tone: "success" },
  onboarding: { label: "Onboarding", tone: "info" },
  grace: { label: "Grace period", tone: "warning" },
  suspended: { label: "Suspended", tone: "danger" },
};
