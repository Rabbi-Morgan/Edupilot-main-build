// GET /handover?code=…&next=… — S26. The last step of signing in at the shared address: the
// one-time code becomes this school address's own sign-in cookie (src/features/auth/handover.ts).
// A route, not a page: it answers with a redirect at once, so the code is never shown or sent on
// as a referrer.
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { SESSION_COOKIE, sessionCookieOptions } from "@/features/auth/cookies";
import { spendHandover } from "@/features/auth/handover";
import { SESSION_DAYS } from "@/features/auth/sessions";
import { safeNext } from "@/features/school-address/rules";
import { currentSchoolHost, schoolOrigin } from "@/features/school-address/server";

export async function GET(request: NextRequest) {
  const host = await currentSchoolHost();
  // An address the Owner changed in the last 2 minutes: the code still works at the new one.
  if (host?.kind === "moved") return noReferrer(NextResponse.redirect(`${schoolOrigin(host.to)}/handover${request.nextUrl.search}`));
  if (host?.kind !== "school") return new NextResponse("Not found", { status: 404 });

  const code = request.nextUrl.searchParams.get("code") ?? "";
  const token = await spendHandover(host.school.id, code, getDb());
  if (!token) return noReferrer(NextResponse.redirect(new URL("/sign-in", request.url)));
  const response = NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next"), "/welcome"), request.url));
  response.cookies.set(SESSION_COOKIE, token, { ...sessionCookieOptions(), maxAge: SESSION_DAYS * 24 * 60 * 60 });
  return noReferrer(response);
}

function noReferrer(response: NextResponse) {
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
