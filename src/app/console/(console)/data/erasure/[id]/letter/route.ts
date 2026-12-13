// GET /console/data/erasure/[id]/letter — the Director's signed letter (Owner only). Removed at erasure.
import { getLetter } from "@/features/platform/erasure";
import { requireOwner } from "@/features/platform/session";

export async function GET(_request: Request, { params }: RouteContext<"/console/data/erasure/[id]/letter">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const letter = owner.role === "owner" ? await getLetter(owner, id) : null;
  if (!letter) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(letter.bytes), {
    headers: { "Content-Type": letter.type, "Content-Disposition": `inline; filename="${letter.name.replace(/[^a-z0-9.\-]/gi, "-")}"`, "Cache-Control": "no-store" },
  });
}
