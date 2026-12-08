// /calendar/events — every event of a month as a list (Figma A13 submenu "Events"; the
// agenda layout of A13.m1). "Pending" lists only the events waiting for approval.
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { requireActor } from "@/features/auth/current-user";
import { listEvents } from "@/features/calendar/events";
import { firstDay, isMonth, lastDay, monthOf } from "@/features/calendar/month";
import { Agenda } from "@/features/calendar/ui/Agenda";
import { CalendarHeader } from "@/features/calendar/ui/CalendarHeader";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Events · Edupilot" };

export default async function EventsPage({ searchParams }: PageProps<"/calendar/events">) {
  const actor = await requireActor();
  const params = await searchParams;
  const month = typeof params.month === "string" && isMonth(params.month) ? params.month : monthOf(todayIso());
  const pendingOnly = params.show === "pending";
  const all = await listEvents(actor, { from: firstDay(month), to: lastDay(month) });
  const events = pendingOnly ? all.filter((e) => e.status === "pending") : all;
  const staff = can(actor, "calendar.staff");

  return (
    <div className={styles.page}>
      <CalendarHeader title="Events" path="/calendar/events" month={month} canManage={can(actor, "calendar.manage")}>
        {staff && (
          <FilterChips
            label="Show"
            items={[
              { href: `/calendar/events?month=${month}`, label: `All (${all.length})`, active: !pendingOnly },
              {
                href: `/calendar/events?month=${month}&show=pending`,
                label: `Pending (${all.filter((e) => e.status === "pending").length})`,
                active: pendingOnly,
              },
            ]}
          />
        )}
      </CalendarHeader>
      {params.deleted === "1" && <AlertBanner tone="success" title="Event deleted." />}
      <Agenda events={events} canEdit={can(actor, "calendar.manage")} empty={pendingOnly ? "Nothing pending this month." : "No events this month."} />
    </div>
  );
}
