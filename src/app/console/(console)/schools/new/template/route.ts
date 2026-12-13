// GET /console/schools/new/template — the pupil import template as XLSX, for Add school step 4
// (Figma P01.4). Same columns as the school's own template on Pupils → Import.
import { importTemplateCsv } from "@/features/pupils/import";
import { requireOwner } from "@/features/platform/session";
import { xlsxFile } from "@/features/platform/spreadsheet";
import { parseCsv } from "@/lib/csv";

export async function GET() {
  await requireOwner();
  const body = await xlsxFile("Pupils", parseCsv(importTemplateCsv()));
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="edupilot-pupil-import-template.xlsx"',
    },
  });
}
