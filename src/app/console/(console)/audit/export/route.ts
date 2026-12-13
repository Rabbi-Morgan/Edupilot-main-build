// GET /console/audit/export — the whole platform audit as CSV (Figma P05 "Export log"). Owner only;
// the export itself is recorded.
import { redirect } from "next/navigation";
import { auditCsv } from "@/features/platform/audit-log";
import { requireOwner } from "@/features/platform/session";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const owner = await requireOwner();
  if (owner.role !== "owner") redirect("/console/audit");
  const rows = await auditCsv(owner);
  return new Response(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="edupilot-platform-audit.csv"` },
  });
}
