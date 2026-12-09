// GET /attendance/absentees/export?day=2026-12-07 — that day's absentee list as CSV (Figma A06.8
// "Export"). Same permission as the page; the service checks it again.
import type { NextRequest } from "next/server";
import { absenteesCsv, attendanceDay } from "@/features/attendance/overview";
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";

export async function GET(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "attendance.view")) return new Response("Not allowed.", { status: 403 });
  const data = await attendanceDay(actor, request.nextUrl.searchParams.get("day"));
  return new Response(absenteesCsv(data.day, data.absentees), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="absentees-${data.day}.csv"`,
    },
  });
}
