// Calendar reminders (plan S10; brief "Notifications [DECIDED]"): every approved event parents
// can see gets a reminder one week before, and the Sunday of the event week brings one message
// listing all that week's events. An event approved less than a week ahead gets its first
// reminder at the next run (it cannot be a week ahead any more). Pending events send nothing.
// Reminders go out from 08:00 school time, never at night.
import { and, eq, gte, lte } from "drizzle-orm";
import { calendarEvents, schools, type CalendarEvent } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import type { SchoolClock } from "@/features/attendance/clock";
import { addDays } from "@/features/fees/money";
import { formatDay } from "@/lib/format";
import { openChannels, readProvider } from "./channels";
import { enqueue, switchedOff, type NewMessage } from "./queue";
import { activePupilsIn, familyContacts, messagesFor } from "./recipients";

export const REMINDER_TIME = "08:00";

export function isSunday(day: string): boolean {
  return new Date(`${day}T12:00:00Z`).getUTCDay() === 0;
}

// The week-before reminder is due from 7 days ahead until the event starts.
export function weekBeforeDue(startsOn: string, today: string): boolean {
  return today >= addDays(startsOn, -7) && today < startsOn;
}

export function eventLine(e: Pick<CalendarEvent, "title" | "startsOn" | "endsOn" | "startTime" | "place">): string {
  const when = e.endsOn > e.startsOn ? `${formatDay(e.startsOn)} to ${formatDay(e.endsOn)}` : formatDay(e.startsOn);
  return `${e.title}: ${when}${e.startTime ? ` at ${e.startTime}` : ""}${e.place ? `, ${e.place}` : ""}`;
}

const forFamily = (event: CalendarEvent, levels: Set<string>) => event.levels.length === 0 || event.levels.some((l) => levels.has(l));

export async function queueCalendarReminders(tx: TenantTx, schoolId: string, clock: SchoolClock): Promise<number> {
  if (clock.time < REMINDER_TIME) return 0;
  const off = await switchedOff(tx);
  const weekBefore = !off.has("calendar_week_before");
  const sunday = !off.has("calendar_event_week") && isSunday(clock.day);
  if (!weekBefore && !sunday) return 0;

  const today = clock.day;
  const events = await tx
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.status, "approved"),
        eq(calendarEvents.forParents, true),
        gte(calendarEvents.startsOn, today),
        lte(calendarEvents.startsOn, addDays(today, 7)),
      ),
    )
    .orderBy(calendarEvents.startsOn, calendarEvents.startTime);
  if (events.length === 0) return 0;

  const channels = openChannels(await readProvider(tx));
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const schoolName = school?.name ?? "";
  const families = await familyContacts(tx, await activePupilsIn(tx));
  const rows: NewMessage[] = [];

  if (weekBefore) {
    for (const event of events.filter((e) => weekBeforeDue(e.startsOn, today))) {
      for (const { contact } of families.filter((f) => forFamily(event, f.levels))) {
        const line = eventLine(event);
        rows.push(
          ...messagesFor(
            contact,
            channels,
            {
              subject: `Coming up: ${event.title}`,
              body: [`Dear ${contact.name},`, `A reminder from ${schoolName}:`, line, event.notes, schoolName].filter(Boolean).join("\n\n"),
              short: `${schoolName}: ${line}.`,
            },
            { type: "calendar_week_before", dedupe: `calendar_week_before:${event.id}:${contact.guardianId}` },
          ),
        );
      }
    }
  }

  if (sunday) {
    const thisWeek = events.filter((e) => e.startsOn <= addDays(today, 6));
    for (const { contact, levels } of families) {
      const mine = thisWeek.filter((e) => forFamily(e, levels));
      if (mine.length === 0) continue;
      const lines = mine.map(eventLine);
      rows.push(
        ...messagesFor(
          contact,
          channels,
          {
            subject: `This week at ${schoolName}`,
            body: [`Dear ${contact.name},`, `Here is what is on at ${schoolName} this week:`, lines.map((l) => `• ${l}`).join("\n"), schoolName].join("\n\n"),
            short: `${schoolName} this week: ${lines.join("; ")}.`,
          },
          { type: "calendar_event_week", dedupe: `calendar_event_week:${today}:${contact.guardianId}` },
        ),
      );
    }
  }
  return enqueue(tx, schoolId, rows);
}
