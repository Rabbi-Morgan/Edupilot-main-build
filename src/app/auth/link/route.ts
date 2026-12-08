// GET /auth/link?token=… — the link in the sign-in email. Signs in and goes to /welcome,
// or back to /sign-in?expired=1 if the link is used, expired or unknown.
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { clearPendingEmail, setSessionCookie } from "@/features/auth/cookies";
import { signInWithLink } from "@/features/auth/sign-in";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await signInWithLink(getDb(), token, request.headers.get("user-agent"));

  if (!result.ok) {
    return NextResponse.redirect(new URL("/sign-in?expired=1", request.url));
  }
  await setSessionCookie(result.sessionToken);
  await clearPendingEmail();
  return NextResponse.redirect(new URL("/welcome", request.url));
}
