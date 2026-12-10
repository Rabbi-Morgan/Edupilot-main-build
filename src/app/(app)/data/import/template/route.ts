// GET /data/import/template — the past results CSV template with two example rows.
import { getActor } from "@/features/auth/current-user";
import { historyTemplateCsv } from "@/features/history/rules";
import { can } from "@/features/permissions/actor";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "data.import")) return new Response("Not allowed.", { status: 403 });
  return new Response(historyTemplateCsv(), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="past-results-template.csv"' },
  });
}
