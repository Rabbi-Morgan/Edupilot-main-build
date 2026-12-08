// /calendar/[id] — edit or delete one event (the A13.d2 form, filled in).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/auth/current-user";
import { comingUp, getEvent } from "@/features/calendar/events";
import { EventForm } from "@/features/calendar/ui/EventForm";
import { can } from "@/features/permissions/actor";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Event · Edupilot" };

export default async function EventPage({ params }: PageProps<"/calendar/[id]">) {
  const actor = await requirePermission("calendar.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [event, upcoming] = await Promise.all([getEvent(actor, id), comingUp(actor, todayIso())]);
  if (!event) notFound();
  return (
    <EventForm
      key={event.updatedAt.getTime()}
      existing={event}
      comingUp={upcoming.filter((e) => e.id !== event.id)}
      canApprove={can(actor, "calendar.approve")}
      defaultDate={event.startsOn}
    />
  );
}
