// GET /payroll/runs/[id]/export — the run as CSV (Figma A19.9 "Export"), account numbers masked.
// The service checks payroll.view again.
import { getActor } from "@/features/auth/current-user";
import { mayViewPayroll } from "@/features/payroll/rules";
import { exportRunCsv } from "@/features/payroll/service";
import { toCsv } from "@/lib/csv";
import { InputError } from "@/lib/input-error";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!mayViewPayroll(actor)) return new Response("Not allowed.", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found.", { status: 404 });
  try {
    const { name, rows } = await exportRunCsv(actor, id);
    return new Response(toCsv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` },
    });
  } catch (error) {
    if (error instanceof InputError) return new Response("Not found.", { status: 404 });
    throw error;
  }
}
