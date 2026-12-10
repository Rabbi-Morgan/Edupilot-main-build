// GET /data/imports/<id>/file — the original file of an import, kept with its record.
import { getActor } from "@/features/auth/current-user";
import { importFile } from "@/features/history/service";
import { can } from "@/features/permissions/actor";

export async function GET(_request: Request, { params }: RouteContext<"/data/imports/[id]/file">) {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "data.import")) return new Response("Not allowed.", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found.", { status: 404 });
  const file = await importFile(actor, id);
  if (!file) return new Response("Not found.", { status: 404 });
  const name = file.fileName.replace(/[^\w.\- ]/g, "_");
  return new Response(file.fileText, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "X-Content-Type-Options": "nosniff" },
  });
}
