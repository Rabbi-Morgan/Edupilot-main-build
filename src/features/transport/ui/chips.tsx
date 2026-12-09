// Status chips used on several transport pages.
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { formatDay } from "@/lib/format";
import type { LicenceState, SeatLevel } from "../rules";

export function SeatChip({ level, percent }: { level: SeatLevel; percent: number }) {
  if (level === "no_bus") return <StatusChip tone="neutral">No bus</StatusChip>;
  if (level === "full") return <StatusChip tone="danger">Full</StatusChip>;
  if (level === "almost_full") return <StatusChip tone="warning">{`Almost full · ${percent}%`}</StatusChip>;
  if (level === "busy") return <StatusChip tone="warning">{`${percent}% full`}</StatusChip>;
  return <StatusChip tone="success">Running</StatusChip>;
}

export function LicenceChip({ state, role }: { state: LicenceState; role: "driver" | "assistant" }) {
  if (role === "assistant") return <StatusChip tone="neutral">On duty</StatusChip>;
  if (state.kind === "expired") return <StatusChip tone="danger">Licence expired</StatusChip>;
  if (state.kind === "expiring") return <StatusChip tone="warning">{`Expires in ${state.days} day${state.days === 1 ? "" : "s"}`}</StatusChip>;
  if (state.kind === "none") return <StatusChip tone="warning">No licence date</StatusChip>;
  return <StatusChip tone="success">Licence valid</StatusChip>;
}

export function dayOrDash(day: string | null) {
  return day ? formatDay(day) : "–";
}
