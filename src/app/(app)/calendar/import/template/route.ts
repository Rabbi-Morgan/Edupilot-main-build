// GET /calendar/import/template — the calendar CSV template with a filled-in first term.
import { getActor } from "@/features/auth/current-user";
import { calendarTemplateCsv } from "@/features/calendar/import";
import { can } from "@/features/permissions/actor";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "calendar.manage")) return new Response("Not allowed.", { status: 403 });
  return new Response(calendarTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="calendar-import-template.csv"',
    },
  });
}
