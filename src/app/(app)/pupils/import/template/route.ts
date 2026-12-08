// GET /pupils/import/template — the CSV template with one example row (Figma A05.3
// "Download template").
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { importTemplateCsv } from "@/features/pupils/import";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "pupils.edit")) return new Response("Not allowed.", { status: 403 });
  return new Response(importTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="pupils-import-template.csv"',
    },
  });
}
