// One message's result as a chip (Figma A06.8 "Caring message" and log "Result" columns).
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import type { MessageStatus as Status } from "@/db/schema";

export function messageStatusLabel(status: Status, retrying: boolean): { label: string; tone: ChipTone } {
  if (status === "queued" && retrying) return { label: "Failed, retrying", tone: "warning" };
  switch (status) {
    case "sent":
      return { label: "Sent", tone: "success" };
    case "queued":
      return { label: "Waiting", tone: "info" };
    case "sending":
      return { label: "Sending", tone: "info" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "skipped":
      return { label: "Not sent", tone: "neutral" };
  }
}

export function MessageStatus({ status, retrying, suffix }: { status: Status; retrying: boolean; suffix?: string }) {
  const { label, tone } = messageStatusLabel(status, retrying);
  return <StatusChip tone={tone}>{suffix ? `${label} ${suffix}` : label}</StatusChip>;
}
