// /setup/attendance — the school's time zone, late time and end of the school day (S6).
// No Figma frame (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { getAttendanceSettings } from "@/features/attendance/settings";
import { AttendanceSettingsForm } from "@/features/attendance/ui/AttendanceSettingsForm";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { LastChange } from "@/features/setup/ui/LastChange";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Attendance setup · Edupilot" };

export default async function AttendanceSetupPage() {
  const actor = await requirePermission("school.manage");
  const [settings, change] = await Promise.all([getAttendanceSettings(actor.schoolId), lastChange(actor, ["attendance_settings"])]);
  return (
    <div className={styles.page}>
      <SetupHeader current="attendance" />
      <AttendanceSettingsForm settings={settings} timeZones={Intl.supportedValuesOf("timeZone")} />
      <LastChange change={change} />
    </div>
  );
}
