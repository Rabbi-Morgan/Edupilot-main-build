// Open days: the days the school is open, which attendance (S6) uses.
//
// Two modes (plan S5), set in School setup → Calendar:
// - Calendar used (default): Monday to Friday inside a term, minus approved Holiday events.
// - Calendar not used: an admin ticks open days by hand (table open_days).
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { calendarEvents, openDays, schoolProfiles, terms } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";

// Every date from..to inclusive (YYYY-MM-DD). Worked out in UTC so no day is skipped or
// repeated when clocks change.
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  const day = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (day <= end) {
    days.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

export function isWeekday(iso: string): boolean {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

async function calendarUsed(tx: TenantTx): Promise<boolean> {
  const [profile] = await tx.select({ used: schoolProfiles.calendarUsed }).from(schoolProfiles);
  return profile?.used ?? true;
}

// Exported for services that are already inside withSchool (S6 attendance).
export async function openDaysIn(tx: TenantTx, from: string, to: string): Promise<string[]> {
  if (!(await calendarUsed(tx))) {
    const rows = await tx
      .select({ day: openDays.day })
      .from(openDays)
      .where(and(gte(openDays.day, from), lte(openDays.day, to)))
      .orderBy(openDays.day);
    return rows.map((r) => r.day);
  }
  const termRows = await tx
    .select({ opensOn: terms.opensOn, closesOn: terms.closesOn })
    .from(terms)
    .where(and(lte(terms.opensOn, to), gte(terms.closesOn, from)));
  const holidays = await tx
    .select({ startsOn: calendarEvents.startsOn, endsOn: calendarEvents.endsOn })
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.type, "holiday"),
        eq(calendarEvents.status, "approved"),
        lte(calendarEvents.startsOn, to),
        gte(calendarEvents.endsOn, from),
      ),
    );
  const closed = new Set(holidays.flatMap((h) => daysBetween(h.startsOn, h.endsOn)));
  return daysBetween(from, to).filter(
    (day) => isWeekday(day) && !closed.has(day) && termRows.some((t) => t.opensOn <= day && day <= t.closesOn),
  );
}

// For attendance (S6) and the calendar pages. Any signed-in person of the school may ask.
export async function openDaysBetween(schoolId: string, from: string, to: string, db: Db = getDb()): Promise<string[]> {
  return withSchool(schoolId, (tx) => openDaysIn(tx, from, to), db);
}

export async function isOpenDay(schoolId: string, day: string, db: Db = getDb()): Promise<boolean> {
  return (await openDaysBetween(schoolId, day, day, db)).length === 1;
}

export async function getCalendarMode(schoolId: string, db: Db = getDb()): Promise<boolean> {
  return withSchool(schoolId, calendarUsed, db);
}

// School setup → Calendar. "Manage school setup" decides how the school works.
export async function setCalendarUsed(actor: Actor, used: boolean, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await calendarUsed(tx);
      if (before === used) return;
      await tx.update(schoolProfiles).set({ calendarUsed: used, updatedAt: new Date() });
      await auditAs(tx, actor, {
        action: "calendar.mode_changed",
        summary: used ? "Open days now come from the calendar" : "Calendar not used: open days are ticked by hand",
        recordType: "calendar_settings",
        oldValue: { calendarUsed: before },
        newValue: { calendarUsed: used },
      });
    },
    db,
  );
}

// "Calendar not used" mode: tick or untick one day. An attendance correction, so audited.
export async function setOpenDay(actor: Actor, day: string, open: boolean, db: Db = getDb()): Promise<void> {
  assertCan(actor, "calendar.manage");
  const iso = parseDate(day);
  if (!iso) throw new InputError("That is not a date.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      if (await calendarUsed(tx)) {
        throw new InputError("Open days come from the calendar. Switch to “calendar not used” in School setup to tick them by hand.");
      }
      const [existing] = await tx.select().from(openDays).where(eq(openDays.day, iso));
      if (Boolean(existing) === open) return;
      if (open) await tx.insert(openDays).values({ schoolId: actor.schoolId, day: iso });
      else await tx.delete(openDays).where(eq(openDays.day, iso));
      await auditAs(tx, actor, {
        action: open ? "open_day.added" : "open_day.removed",
        summary: `${open ? "Marked" : "Unmarked"} ${iso} as an open day`,
        recordType: "open_day",
        recordLabel: iso,
        oldValue: { open: !open },
        newValue: { open },
      });
    },
    db,
  );
}
