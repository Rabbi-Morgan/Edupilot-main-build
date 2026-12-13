// GET /console/licences/export — the P02 list as CSV ("Export list").
import { licencesCsv, listLicences } from "@/features/platform/licences";
import { requireOwner } from "@/features/platform/session";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const owner = await requireOwner();
  const rows = await listLicences(owner);
  return new Response(toCsv(licencesCsv(rows)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="edupilot-licences.csv"` },
  });
}
