// /calendar/open-days — the days attendance is taken (plan S5). With the calendar used they
// are worked out (terms minus holidays) and shown; with "calendar not used" (School setup →
// Calendar) each day is ticked here by hand. No Figma frame (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/features/auth/current-user";
import { firstDay, isMonth, lastDay, monthOf } from "@/features/calendar/month";
import { getCalendarMode, openDaysBetween } from "@/features/calendar/open-days";
import { CalendarHeader } from "@/features/calendar/ui/CalendarHeader";
import { OpenDaysGrid } from "@/features/calendar/ui/OpenDaysGrid";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Open days · Edupilot" };

export default async function OpenDaysPage({ searchParams }: PageProps<"/calendar/open-days">) {
  const actor = await requirePermission("calendar.manage");
  const params = await searchParams;
  const month = typeof params.month === "string" && isMonth(params.month) ? params.month : monthOf(todayIso());
  const [used, days] = await Promise.all([
    getCalendarMode(actor.schoolId),
    openDaysBetween(actor.schoolId, firstDay(month), lastDay(month)),
  ]);
  return (
    <div className={styles.page}>
      <CalendarHeader title="Open days" path="/calendar/open-days" month={month} canManage={false} />
      <p className={styles.cardText}>
        {used ? (
          <>
            {days.length} open {days.length === 1 ? "day" : "days"} this month: Monday to Friday inside a term, except Holiday
            events. To tick days by hand instead, turn off the calendar in{" "}
            {can(actor, "school.manage") ? <Link href="/setup/calendar">School setup → Calendar</Link> : "School setup → Calendar"}.
          </>
        ) : (
          <>
            The calendar is not used for open days. Tap a day to mark it open or closed. {days.length} open{" "}
            {days.length === 1 ? "day" : "days"} this month.
          </>
        )}
      </p>
      <OpenDaysGrid key={month} month={month} openDays={days} editable={!used} />
    </div>
  );
}
