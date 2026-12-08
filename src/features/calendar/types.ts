// Event types (Figma A13 legend, owner's choice in S5) and how each one looks.
// Holiday is the only type that closes the school (see open-days.ts).
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import type { EventType } from "@/db/schema";

export const EVENT_TYPES: { key: EventType; label: string; short: string; tone: ChipTone }[] = [
  { key: "school_event", label: "School event", short: "Event", tone: "brand" },
  { key: "exam", label: "Exam or results", short: "Exam", tone: "info" },
  { key: "fees", label: "Fees", short: "Fees", tone: "warning" },
  { key: "holiday", label: "Holiday", short: "Holiday", tone: "neutral" },
  { key: "activity", label: "Activity", short: "Activity", tone: "success" },
];

export function isEventType(value: string): value is EventType {
  return EVENT_TYPES.some((t) => t.key === value);
}

export function eventType(key: string) {
  return EVENT_TYPES.find((t) => t.key === key) ?? EVENT_TYPES[0];
}

// Words people put in a spreadsheet or another calendar's category, matched to a type.
// "Event", "Exam", "Test", "Break" are common in Nigerian school calendars.
const TYPE_WORDS: [RegExp, EventType][] = [
  [/holiday|break|mid-?term|vacation|closed/i, "holiday"],
  [/exam|test|result|assessment/i, "exam"],
  [/fee|payment|invoice/i, "fees"],
  [/activity|sport|club|excursion|trip/i, "activity"],
  [/event|meeting|day|ceremony|assembly/i, "school_event"],
];

// A typed type ("Holiday", "exam", "School event") → its key, or null if not recognised.
export function typeFromText(text: string): EventType | null {
  const clean = text.trim().toLowerCase();
  if (!clean) return null;
  const exact = EVENT_TYPES.find((t) => t.key === clean || t.label.toLowerCase() === clean || t.short.toLowerCase() === clean);
  if (exact) return exact.key;
  return TYPE_WORDS.find(([pattern]) => pattern.test(clean))?.[1] ?? null;
}
