// GET /r/<token>/photo — the pupil photo on a result link's card, only for a browser that passed
// the four-digit check for this link (S11).
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { detectPhotoType } from "@/features/pupils/pupils";
import { PASS_COOKIE } from "@/features/result-links/rules";
import { linkPhoto } from "@/features/result-links/viewer";

export async function GET(_request: Request, { params }: RouteContext<"/r/[token]/photo">) {
  const { token } = await params;
  const photo = await linkPhoto(token, (await cookies()).get(PASS_COOKIE)?.value);
  if (!photo) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(photo), {
    headers: { "Content-Type": detectPhotoType(photo) ?? "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
