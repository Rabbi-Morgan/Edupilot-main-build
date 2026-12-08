// /setup/calendar — does the school use the calendar for its open days, or tick them by hand
// ("calendar not used", plan S5)? No Figma frame (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { getCalendarMode } from "@/features/calendar/open-days";
import { CalendarModeForm } from "@/features/calendar/ui/CalendarModeForm";
import { lastChange } from "@/features/setup/last-change";
import { LastChange } from "@/features/setup/ui/LastChange";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Calendar setup · Edupilot" };

export default async function CalendarSetupPage() {
  const actor = await requirePermission("school.manage");
  const [calendarUsed, change] = await Promise.all([getCalendarMode(actor.schoolId), lastChange(actor, ["calendar_settings"])]);
  return (
    <div className={styles.page}>
      <SetupHeader current="calendar" />
      <CalendarModeForm calendarUsed={calendarUsed} />
      <LastChange change={change} />
    </div>
  );
}
