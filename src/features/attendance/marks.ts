// A day's mark is two halves, morning and afternoon. These four names are what people see and
// what corrections store. Each half present counts 0.5 (plan S6, "half-day counting").

export type MarkState = "present" | "morning" | "afternoon" | "absent";

export const MARK_STATES: { key: MarkState; label: string; tone: "success" | "info" | "danger" }[] = [
  { key: "present", label: "Present", tone: "success" },
  { key: "morning", label: "Morning only · 0.5", tone: "info" },
  { key: "afternoon", label: "Afternoon only · 0.5", tone: "info" },
  { key: "absent", label: "Absent", tone: "danger" },
];

export function isMarkState(value: string): value is MarkState {
  return MARK_STATES.some((s) => s.key === value);
}

export function markLabel(state: MarkState): string {
  return MARK_STATES.find((s) => s.key === state)?.label ?? state;
}

export function markTone(state: MarkState) {
  return MARK_STATES.find((s) => s.key === state)?.tone ?? "neutral";
}

type Halves = { morning: boolean; afternoon: boolean };

// No row at all (never scanned, never ticked) is absent.
export function markState(mark: Halves | null | undefined): MarkState {
  if (!mark) return "absent";
  if (mark.morning && mark.afternoon) return "present";
  if (mark.morning) return "morning";
  if (mark.afternoon) return "afternoon";
  return "absent";
}

export function halvesOf(state: MarkState): Halves {
  return { morning: state === "present" || state === "morning", afternoon: state === "present" || state === "afternoon" };
}

// 1, 0.5 or 0 days.
export function dayValue(mark: Halves | null | undefined): number {
  if (!mark) return 0;
  return (mark.morning ? 0.5 : 0) + (mark.afternoon ? 0.5 : 0);
}
