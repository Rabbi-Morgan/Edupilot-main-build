// GET /pupils/<id>/photo — a pupil's photo, for people who may view pupils. The school comes
// from the session; another school's pupil id finds nothing (row-level security).
import { getActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { getPupilPhoto } from "@/features/pupils/pupils";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  if (!can(actor, "pupils.view")) return new Response("Not allowed.", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found.", { status: 404 });
  const photo = await getPupilPhoto(actor, id);
  if (!photo) return new Response("No photo.", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
