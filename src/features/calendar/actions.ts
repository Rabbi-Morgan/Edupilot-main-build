"use server";
// Server actions for the calendar. Each finds the signed-in person and hands over to a
// service, which checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { approveEvents, createEvent, deleteEvent, updateEvent } from "./events";
import { checkCalendarImport, runCalendarImport } from "./import";
import { eventFromForm } from "./input";
import { setCalendarUsed, setOpenDay } from "./open-days";

export type CalendarFormState = { error?: string; done?: boolean; message?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function run(work: () => Promise<string | void>): Promise<CalendarFormState> {
  let message: string | void;
  try {
    message = await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/calendar", "layout");
  return { done: true, message: message ?? undefined };
}

export async function createEventAction(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const actor = await requireActor();
  let approved = false;
  const result = await run(async () => {
    approved = (await createEvent(actor, eventFromForm(form))).approved;
  });
  if (result.done) redirect(`/calendar?month=${text(form, "startsOn").slice(0, 7)}&saved=${approved ? "approved" : "pending"}`);
  return result;
}

export async function updateEventAction(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const actor = await requireActor();
  let approved = false;
  const result = await run(async () => {
    approved = (await updateEvent(actor, text(form, "eventId"), eventFromForm(form))).approved;
  });
  if (result.done) redirect(`/calendar?month=${text(form, "startsOn").slice(0, 7)}&saved=${approved ? "approved" : "pending"}`);
  return result;
}

export async function deleteEventAction(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const actor = await requireActor();
  const result = await run(() => deleteEvent(actor, text(form, "eventId")));
  if (result.done) redirect("/calendar/events?deleted=1");
  return result;
}

// One event ("Approve") or every ticked event ("Approve selected").
export async function approveEventsAction(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const actor = await requireActor();
  return run(async () => {
    // A row's own "Approve" button sends "only"; "Approve selected" sends the ticked boxes.
    const only = text(form, "only");
    const ids = only ? [only] : form.getAll("eventId").map(String);
    if (ids.length === 0) throw new InputError("Tick the events to approve.");
    const count = await approveEvents(actor, ids);
    return count === 1 ? "Approved 1 event. Parents can see it now." : `Approved ${count} events. Parents can see them now.`;
  });
}

export async function setCalendarUsedAction(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const actor = await requireActor();
  const result = await run(() => setCalendarUsed(actor, form.get("calendarUsed") === "on"));
  revalidatePath("/setup", "layout");
  return result;
}

export async function setOpenDayAction(day: string, open: boolean): Promise<CalendarFormState> {
  const actor = await requireActor();
  return run(() => setOpenDay(actor, day, open));
}

// Import: step 2 reads the file and checks it; step 3 imports the ready events. The file's
// text travels back in a hidden field, as for the pupil import.
export type CalendarImportState = {
  error?: string;
  fileName?: string;
  text?: string;
  check?: Awaited<ReturnType<typeof checkCalendarImport>>;
  result?: Awaited<ReturnType<typeof runCalendarImport>>;
};

export async function checkCalendarImportAction(_prev: CalendarImportState, form: FormData): Promise<CalendarImportState> {
  const actor = await requireActor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .csv or .ics file." };
  const name = file.name.toLowerCase();
  if (!name.endsWith(".csv") && !name.endsWith(".ics")) {
    return { error: "Upload a .csv file from the template, or an .ics file exported from another calendar." };
  }
  const content = await file.text();
  try {
    return { fileName: file.name, text: content, check: await checkCalendarImport(actor, file.name, content) };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
}

export async function runCalendarImportAction(_prev: CalendarImportState, form: FormData): Promise<CalendarImportState> {
  const actor = await requireActor();
  const fileName = text(form, "fileName");
  const content = text(form, "text");
  try {
    const result = await runCalendarImport(actor, fileName, content);
    revalidatePath("/calendar", "layout");
    return { fileName, result };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message, fileName, text: content };
    throw error;
  }
}
