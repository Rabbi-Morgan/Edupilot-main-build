// /calendar — Figma A13.d1 Month view (desktop 2057:74) and A13.m1 Agenda (phone 2057:462).
// Everyone signed in can open it: staff see every event (pending ones outlined and tagged);
// parents see only approved events meant for them (src/features/calendar/events.ts).
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { requireActor } from "@/features/auth/current-user";
import { listEvents } from "@/features/calendar/events";
import { isMonth, lastDay, monthOf, monthWeeks } from "@/features/calendar/month";
import { Agenda } from "@/features/calendar/ui/Agenda";
import { CalendarHeader } from "@/features/calendar/ui/CalendarHeader";
import own from "@/features/calendar/ui/calendar.module.css";
import { Legend, MonthGrid } from "@/features/calendar/ui/MonthGrid";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { getCurrentTerm } from "@/features/setup/terms";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Calendar · Edupilot" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const actor = await requireActor();
  const params = await searchParams;
  const today = todayIso();
  const month = typeof params.month === "string" && isMonth(params.month) ? params.month : monthOf(today);
  const weeks = monthWeeks(month);
  const [events, term] = await Promise.all([
    // The whole grid, including the days of the months either side.
    listEvents(actor, { from: weeks[0][0], to: weeks[weeks.length - 1][6] }),
    getCurrentTerm(actor.schoolId),
  ]);
  const canManage = can(actor, "calendar.manage");
  const thisMonth = events.filter((e) => e.startsOn <= lastDay(month) && e.endsOn >= `${month}-01`);

  return (
    <div className={styles.page}>
      <CalendarHeader title="Calendar" path="/calendar" month={month} termLabel={term?.label.split(" · ")[1]} canManage={canManage}>
        <Legend />
      </CalendarHeader>
      {params.saved === "approved" && <AlertBanner tone="success" title="Event saved. Staff and parents it is for can see it." />}
      {params.saved === "pending" && (
        <AlertBanner tone="info" title="Event saved. It waits for approval before parents see it." />
      )}
      <MonthGrid month={month} events={events} today={today} canEdit={canManage} />
      <Agenda events={thisMonth} canEdit={canManage} className={own.phoneOnly} />
    </div>
  );
}
