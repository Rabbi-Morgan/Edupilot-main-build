// GET /practice/enter?token= — where the parent portal's "Practice" button lands (owner's
// choice, S15). The token was made a moment ago by a server action and works once, for 5
// minutes; it is never emailed, so no scanner can open it first.
import { NextResponse, type NextRequest } from "next/server";
import { enterWithLink } from "@/features/practice/school-link";
import { setPracticeCookie } from "@/features/practice/session";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const session = await enterWithLink(token);
  if (!session) return NextResponse.redirect(new URL("/practice/sign-in?link=expired", request.url));
  await setPracticeCookie(session);
  return NextResponse.redirect(new URL("/practice", request.url));
}
