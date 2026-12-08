// The rules for one calendar event, shared by the form and both imports (CSV, ICS).
import type { EventType } from "@/db/schema";
import { isLevel, type Level } from "@/features/setup/levels";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { isEventType } from "./types";

export type EventInput = {
  title: string;
  type: string;
  startsOn: string;
  endsOn: string;
  startTime: string;
  endTime: string;
  place: string;
  notes: string;
  forStaff: boolean;
  forParents: boolean;
  levels: string[];
};

export type CleanEvent = {
  title: string;
  type: EventType;
  startsOn: string;
  endsOn: string;
  startTime: string;
  endTime: string;
  place: string;
  notes: string;
  forStaff: boolean;
  forParents: boolean;
  levels: Level[];
};

const TIME = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;

// "9:00", "09.00" → "09:00"; empty stays empty (an all-day event).
export function cleanTime(text: string): string | null {
  const value = text.trim();
  if (!value) return "";
  const match = TIME.exec(value);
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : null;
}

export function cleanEvent(input: EventInput): CleanEvent {
  const title = input.title.trim();
  if (!title) throw new InputError("Enter a title for the event.");
  if (title.length > 120) throw new InputError("Keep the title under 120 letters.");
  if (!isEventType(input.type)) throw new InputError("Choose the type of event.");

  const startsOn = parseDate(input.startsOn);
  if (!startsOn) throw new InputError("Enter the date of the event.");
  // An empty end date means a one-day event.
  const endsOn = input.endsOn.trim() ? parseDate(input.endsOn) : startsOn;
  if (!endsOn) throw new InputError("Enter a valid end date, or leave it empty for one day.");
  if (endsOn < startsOn) throw new InputError("The event cannot end before it starts.");

  const startTime = cleanTime(input.startTime);
  const endTime = cleanTime(input.endTime);
  if (startTime === null || endTime === null) throw new InputError("Enter times like 10:00, or leave them empty for all day.");
  if (endTime && !startTime) throw new InputError("Enter the start time too.");
  if (startTime && endTime && startsOn === endsOn && endTime <= startTime) {
    throw new InputError("The end time must be after the start time.");
  }

  if (!input.forStaff && !input.forParents) throw new InputError("Choose who sees this: staff, parents or both.");
  const levels = [...new Set(input.levels)];
  if (!levels.every(isLevel)) throw new InputError("Choose levels from the list.");

  return {
    title,
    type: input.type,
    startsOn,
    endsOn,
    startTime,
    endTime,
    place: input.place.trim().slice(0, 120),
    notes: input.notes.trim().slice(0, 1000),
    forStaff: input.forStaff,
    forParents: input.forParents,
    levels,
  };
}

export function eventFromForm(form: FormData): EventInput {
  const text = (name: string) => String(form.get(name) ?? "");
  return {
    title: text("title"),
    type: text("type"),
    startsOn: text("startsOn"),
    endsOn: text("endsOn"),
    startTime: text("startTime"),
    endTime: text("endTime"),
    place: text("place"),
    notes: text("notes"),
    forStaff: form.get("forStaff") === "on",
    forParents: form.get("forParents") === "on",
    levels: form.getAll("levels").map(String),
  };
}
