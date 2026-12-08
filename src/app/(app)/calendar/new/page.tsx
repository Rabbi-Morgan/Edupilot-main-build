// /calendar/new — Figma A13.d2 New event (desktop 2057:307, phone 2057:546).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { comingUp } from "@/features/calendar/events";
import { EventForm } from "@/features/calendar/ui/EventForm";
import { can } from "@/features/permissions/actor";
import { parseDate, todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "New event · Edupilot" };

export default async function NewEventPage({ searchParams }: PageProps<"/calendar/new">) {
  const actor = await requirePermission("calendar.manage");
  const params = await searchParams;
  const today = todayIso();
  // "Add event" from a later month starts on that month's first day.
  const asked = typeof params.date === "string" ? parseDate(params.date) : null;
  const defaultDate = asked && asked > today ? asked : today;
  return <EventForm comingUp={await comingUp(actor, today)} canApprove={can(actor, "calendar.approve")} defaultDate={defaultDate} />;
}
