// GET /parent/photo?child= — a child's photo for their parent (S11). Only the parent's own
// children; anything else is 404, like every portal lookup.
import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/features/auth/current-user";
import { getChildPhoto } from "@/features/portal/account";
import { mayUsePortal, NotYourChildError } from "@/features/portal/children";
import { detectPhotoType } from "@/features/pupils/pupils";

export async function GET(request: NextRequest) {
  const actor = await getActor();
  if (!actor || !mayUsePortal(actor)) return new NextResponse(null, { status: 404 });
  const childId = request.nextUrl.searchParams.get("child") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(childId)) return new NextResponse(null, { status: 404 });
  try {
    const photo = await getChildPhoto(actor, childId);
    if (!photo) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(photo), {
      headers: { "Content-Type": detectPhotoType(photo) ?? "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400" },
    });
  } catch (error) {
    if (error instanceof NotYourChildError) return new NextResponse(null, { status: 404 });
    throw error;
  }
}
