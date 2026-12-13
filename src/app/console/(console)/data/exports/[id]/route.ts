// GET /console/data/exports/[id] — downloads a ready export (Owner only, recorded in the platform audit).
import { downloadExport } from "@/features/platform/exports";
import { requireOwner } from "@/features/platform/session";
import { InputError } from "@/lib/input-error";

export async function GET(_request: Request, { params }: RouteContext<"/console/data/exports/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  try {
    const file = await downloadExport(owner, id);
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file.fileName.replace(/[^a-z0-9.\-]/gi, "-")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof InputError) return new Response(error.message, { status: 410 });
    throw error;
  }
}
