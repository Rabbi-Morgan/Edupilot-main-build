// /calendar/import — load a term calendar from the CSV template or an .ics file (plan S5).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { ImportCalendar } from "@/features/calendar/ui/ImportCalendar";
import { can } from "@/features/permissions/actor";

export const metadata: Metadata = { title: "Import calendar · Edupilot" };

export default async function ImportCalendarPage() {
  const actor = await requirePermission("calendar.manage");
  return <ImportCalendar approvesOwn={can(actor, "calendar.approve")} />;
}
