// Chip colour for each account status. Figma's Users chips: Active (green), Invite sent
// (amber), Disabled (grey); the other sign-in states reuse the chip tones (DESIGN-GAPS #156).
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import type { AccountStatus } from "../account-status";

export const ACCOUNT_TONE: Record<AccountStatus, ChipTone> = {
  Active: "success",
  Invited: "warning",
  "Not invited yet": "warning",
  "Invitation expired": "danger",
  Locked: "danger",
  Disabled: "neutral",
};
