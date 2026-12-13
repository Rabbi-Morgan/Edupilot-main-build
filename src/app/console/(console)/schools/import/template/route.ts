// GET /console/schools/import/template — the Import schools template as XLSX (Figma P01.9).
import { schoolTemplate } from "@/features/platform/school-import";
import { requireOwner } from "@/features/platform/session";

export async function GET() {
  await requireOwner();
  return new Response(new Uint8Array(await schoolTemplate()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="edupilot-schools-template.xlsx"',
    },
  });
}
